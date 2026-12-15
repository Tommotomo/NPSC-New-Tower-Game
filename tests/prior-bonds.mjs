import assert from 'node:assert/strict';
import {test} from 'node:test';
import {playerEdits} from '../dist/game/player-profile.js';
import {readRpCommands,describeRpCommands,rpCommandSpans} from '../dist/game/rp-commands.js';
import {createWorldScope} from '../dist/game/account-world.js';
import {turnRewindTarget,rewindToBeforeTurn} from '../dist/game/turn-rewind.js';
import {playerEditor,playerAnswers} from '../dist/ui/player-editor.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {composeMail,syncMailState,visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {buildAnnexVoiceRequest} from '../dist/game/annex-voice.js';
import {createGame,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,needsSceneModel,buildSceneRequest,discardPendingScene} from '../dist/game/reply-turn.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {buildRegenerateOpeningRequest} from '../dist/game/profile-opening.js';
import {returningOpening} from '../dist/game/campaign-opening.js';
import {buildCompletedSceneRequest,completedSceneTarget,replaceCompletedScene} from '../dist/game/completed-scene.js';
import {buildChapterSummaryRequest} from '../dist/game/chapter-memory.js';
import {recallScenes} from '../dist/game/scene-memory.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
const check=(s,name='남라온')=>characterAffinities(s).get(name);
const send=(s,text,ai=false)=>advanceScene(s,{kind:'act',text,expectedTurn:s.turn},ai);
const reload=s=>importGameBackup(exportGameBackup(s));
const a={person:'남라온',relation:'소꿉친구',trust:85,story:'둘이 열두 살 때 다리 밑에 작은 보물 상자를 묻었다.'};
const b={person:'모세',relation:'존경하는 상관',trust:75,story:'조용한 예배당에서 첫 임무를 받았다.'};
const create=(target=a.person)=>createGame({name:'여울',priorBonds:[a,b]},{firstMeeting:target});

test('사전 인연은 첫 만남과 재회에서 서로 알아보되 원문은 설정과 수첩에서 확인한다',()=>{
  const s=reload(create());
  assert.deepEqual(s.player.priorBonds,[a,b]);
  assert.equal(check(s).trust,85);
  assert.equal(check(s).stage,'소꿉친구');
  assert.equal(check(s,b.person).trust,75);
  assert.equal(check(s,b.person).stage,'존경하는 상관');
  assert.ok(partyRoster(s).known.includes(b.person));
  assert.deepEqual(partyRoster(s).present,[a.person]);
  const openingText=s.log[0].text;
  assert.match(openingText,/남라온.*알아보고/u);
  for (const text of [openingText,returningOpening(true,a.person,false,s.player,s).gm,returningOpening(true,b.person,false,s.player,s).gm]) {
    assert.ok(!text.includes(a.story) && !text.includes(b.story));
    assert.ok(!text.includes(a.relation) && !text.includes(b.relation));
  }
  assert.ok(!s.log.some(l=>l.role==='companion' && l.text.includes('저는 남라온')));
  const opening=buildRegenerateOpeningRequest(s);
  assert.deepEqual(JSON.parse(opening.prompt).priorBonds.map(row=>row.person),[a.person]);
  assert.ok(opening.prompt.includes(a.story));
  assert.match(opening.system,/원문을.*그대로 옮기/u);
  assert.match(opening.system,/재회/u);
  assert.ok(renderClimberBook(s,'quest',{person:a.person,personLoreTab:'rels'}).includes(a.story));
  assert.ok(playerAnswers(s.player,1).includes(b.story));
});

test('예전 슬롯의 진행 기록과 확정된 연인 관계를 유지하고 사연만 편집해도 신뢰가 초기화되지 않는다',()=>{
  const s=reload(createGame({name:'여울'},{firstMeeting:'남라온'}));
  assert.ok(!s.player.priorBonds);
  send(s,'/관계 남라온 연인');
  const old=structuredClone(s.log), turn=s.turn;
  const edited={...s.player,priorBonds:[a,b]};
  updatePlayerProfile(s,playerEdits(s.player,edited));
  assert.equal(s.turn,turn);
  assert.deepEqual(s.log.slice(0,old.length),old);
  assert.equal(check(s).stage,'연인');
  assert.equal(check(s).trust,85);
  send(s,'/신뢰 남라온 -20');
  const n=reload(s);
  const story='그해 첫눈이 오던 날 태엽새를 같이 고쳐 날렸다.';
  const count=n.log.length;
  updatePlayerProfile(n,{priorBonds:[{...a,story},b]});
  assert.equal(n.log.length,count);
  assert.equal(check(n).trust,65);
  assert.equal(check(n).stage,'연인');
  send(n,'라온아, 우리 어릴 때 기억나?',true);
  const id=n.pendingReply.id;
  assert.equal(needsSceneModel(n,id),true);
  const req=buildSceneRequest(n,id);
  assert.ok(req.prompt.includes(story) && !req.prompt.includes(a.story));
  finishScene(n,id);
  assert.equal(n.log.at(-1).role,'companion');
  assert.ok(!n.log.at(-1).text.includes(story) && !n.log.at(-1).text.includes(a.story));
  updatePlayerProfile(n,{priorBonds:[{...a,trust:0,story}]});
  assert.equal(check(n).trust,0);
  assert.equal(check(n,b.person),undefined);
  updatePlayerProfile(n,{priorBonds:[]});
  assert.equal(check(n).stage,'연인');
  assert.equal(check(n).trust,65);
  assert.equal(n.player.priorBonds,undefined);
  validateRecord(n);
});

test('빈 신뢰는 기존 값과 소속 기본값을 보존하며 입력한 0과 구분된다',()=>{
  const s=createGame({name:'여울',affiliation:'canaan:procession',priorBonds:[{...b,trust:null}]});
  assert.equal(check(s,b.person).trust,40);
  send(s,'/신뢰 모세 88');
  updatePlayerProfile(s,{priorBonds:[{...b,trust:null,story:'하루 동안 성소에서 함께 일했다.'}]});
  assert.equal(check(s,b.person).trust,88);
  updatePlayerProfile(s,{priorBonds:[{...b,trust:0}]});
  assert.equal(check(reload(s),b.person).trust,0);
});

test('/신뢰 절대값·가감·조회는 경험치와 무관하고 관계, 호감도, 시간, 다른 인물을 바꾸지 않는다',()=>{
  const s=create();
  const score=check(s).score, other=check(s,b.person),time=s.clock.elapsedMinutes;
  for (const [arg,value] of [['85',85],['+10',95],['-20',75],['+100',100],['−100',0],['55',55],['',55]]) {
    send(s,('/신뢰 남라온 '+arg).trim(),true);
    validateRecord(s);
    assert.equal(needsSceneModel(s,s.pendingReply.id),false);
    finishScene(s,s.pendingReply.id);
    assert.equal(check(s).trust,value);
    assert.equal(check(s).score,score);
    assert.equal(check(s).stage,a.relation);
    assert.equal(s.clock.elapsedMinutes,time);
    assert.deepEqual(check(s,b.person),other);
  }
  assert.match(s.log.at(-1).text,/신뢰 55 \/ 100/u);
  const n=reload(s);
  send(n,'/신뢰 라온 +15');
  assert.equal(check(n).trust,70);
  rewindToBeforeTurn(n,turnRewindTarget(n,n.turn));
  assert.equal(check(n).trust,55);
  n.log.push({id:crypto.randomUUID(),turn:n.turn,place:n.place,role:'system',text:'선물',giftAction:{person:'남라온',points:4,bypassDailyCap:true}});
  assert.equal(check(reload(n)).trust,59);
});

test('명령 오류는 턴을 만들지 않고 미완료 AI 장면을 버리면 신뢰도 그대로다',()=>{
  const s=create(), before=structuredClone(s);
  for (const text of ['/신뢰','/신뢰 남라온 101','/신뢰 남라온 -200','/신뢰 남라온 5.5','/신뢰 남라온 12점','/신뢰 여울 +10','/신뢰 미등록인물 88','/신뢰 남라온 +2 /대기 1시간']) {
    assert.throws(()=>send(s,text));
    assert.deepEqual(s,before);
  }
  const words='*손을 흔든다. /신뢰 남라온 -10*';
  const span=rpCommandSpans(s,words)[0];
  assert.equal(words.slice(span.start,span.end),'/신뢰 남라온 -10');
  assert.match(describeRpCommands(readRpCommands(s,words)),/-10/u);
  assert.ok(!readRpCommands(s,'ooc- /신뢰 남라온 80이 무슨 뜻이야?').trust);
  send(s,words,true);
  const id=s.pendingReply.id;
  assert.equal(check(s).trust,85);
  assert.equal(JSON.parse(buildSceneRequest(s,id).prompt).playerAffinities.find(row=>row.person===a.person).trust,75);
  discardPendingScene(s,id);
  assert.equal(check(s).trust,85);
});

test('과거에 대한 직접 질문도 상대의 기억을 참고해 배역의 말투로 답하고 다시 쓸 수 있다',()=>{
  const s=create(null);
  s.ui.rpFocus=true;
  changeParty(s,'meet',b.person);
  send(s,'모세에게 편지를 내민다.',true);
  const id=s.pendingReply.id;
  const request=buildSceneRequest(s,id);
  assert.match(request.system,/priorBonds/u);
  assert.ok(request.prompt.includes(b.story) && !request.prompt.includes(a.story));
  finishScene(s,id);
  changeParty(s,'meet',a.person);
  send(s,'모세, 예전 일을 기억하세요?',true);
  const next=s.pendingReply.id;
  assert.equal(needsSceneModel(s,next),true);
  const scene=JSON.parse(buildSceneRequest(s,next).prompt);
  assert.equal(scene.thisTurn.addressedTo,b.person);
  assert.equal(scene.priorBonds[0].story,b.story);
  const reply='예배당에서 맡겼던 첫 임무 말인가?';
  finishScene(s,next,{provider:'test',model:'test',text:JSON.stringify({scene:[
    {gm:'모세가 봉투를 받아 들고 고개를 끄덕인다.'},{speaker:b.person,text:reply},
  ]})});
  assert.equal(s.log.at(-1).text,reply);
  assert.equal(s.log.at(-1).speaker,b.person);
  assert.ok(!s.log.some(line=>line.text.includes(a.story) || line.text.includes(b.story)));
  assert.equal(completedSceneTarget(s)?.mode,'replay');
  changeParty(s,'dismiss',b.person);
  send(s,'모세, 기억하세요?');
  assert.ok(!s.log.at(-1).text.includes(b.story));
});

test('편지와 거처 대화에서도 인물 본인의 사연을 사용한다',()=>{
  const s=create();
  s.field.coins=200;
  const sent=composeMail(s,{to:a.person,toKind:'fixed',text:'종문성에서 보고 한참이 지났네. 잘 지내니?'}).entry;
  s.clock.elapsedMinutes=sent.arriveAt+36*60;
  syncMailState(s);
  const letter=visibleInbox(s).find(m=>m.replyToOutboxId===sent.id);
  for (const req of [buildMailRequest(s,letter.id),buildAnnexVoiceRequest(s,{companion:{name:a.person},ctx:{}})]) {
    assert.match(req.system,/priorBonds/u);
    assert.deepEqual(JSON.parse(req.prompt).priorBonds.map(row=>row.story),[a.story]);
    assert.ok(!req.prompt.includes(b.story));
  }
});

test('입력 오류와 중복 인물은 저장되지 않고 사용자 사연이 HTML이나 명령으로 해석되지 않는다',()=>{
  const s=create();
  const old=structuredClone(s);
  for (const bad of [[a,a],[{...a,person:'가짜'}],[{...a,trust:-1}],[{...a,trust:100.5}],[{...a,story:'글'.repeat(1001)}],[{...a,relation:''}]]) {
    assert.throws(()=>updatePlayerProfile(s,{priorBonds:bad}));
    assert.deepEqual(s,old);
  }
  assert.throws(()=>createGame({name:a.person,priorBonds:[a]}));
  const data={...a,story:'</textarea><img onerror=bad> /신뢰 남라온 0'};
  updatePlayerProfile(s,{priorBonds:[data]});
  for (const mode of ['create','edit']) {
    const html=playerEditor({player:s.player,mode});
    assert.ok(!html.includes(data.story));
    assert.match(html,/data-bond-story/u);
    assert.match(html,/&lt;img/u);
  }
  // 대화 자체로 얻는 신뢰만 반영되고, 사연 속 명령은 실행되지 않는다.
  const control=create();
  assert.equal(check(s).trust,85);
  send(control,'남라온, 나 기억나?');
  send(s,'남라온, 나 기억나?');
  assert.equal(check(s).trust,check(control).trust);
  assert.ok(!s.log.at(-1).text.includes(data.story));
});

test('사전 인연도 같은 세계의 혼인 기록을 존중하며 독립 세계에는 영향이 없다',()=>{
  const worldScope=createWorldScope();
  const first=createGame({name:'가람'},{worldScope,worldStartMode:'custom',worldStartDate:'2026-12-01'});
  send(first,'/관계 남라온 부부');
  const profile={name:'이솔',priorBonds:[{...a,relation:'약혼자'}]};
  assert.throws(()=>createGame(profile,{worldScope,worldStartMode:'continue'}),/약혼/u);
  const other=createGame(profile,{worldScope,worldStartMode:'isolated'});
  assert.equal(check(other).stage,'약혼자');
});

test('사연에 들어간 단어, 평범한 지문과 인사는 일반 대화와 동일하게 처리한다',()=>{
  const bond={...a,story:'장마철 종소리가 울리면 건너편 처마 밑에서 비를 피했다.'};
  const saved=createGame({name:'여울'},{firstMeeting:bond.person,travelTogether:false});
  updatePlayerProfile(saved,{priorBonds:[bond,b]});
  const examples=[
    '라온아, 밖에서 종소리가 들려?',
    '우리 둘만 들리게 말해 줘.',
    '*우리 둘은 복도에서 멈춰 섰다. 새소리가 들려왔다.*',
    '하나 기억해 둬. 오늘은 늦으면 안 돼.',
    '소꿉친구끼리 그렇게 말해도 돼?',
    '라온아, 내가 누구를 찾아가야 할까?',
    '오랜만이야!',
    '어릴 때 우리 처음 만났던 날 기억나?',
  ];
  for (const focus of [false,true]) {
    for (const words of examples) {
      const s=reload(saved);
      s.ui.rpFocus=focus;
      const offset=s.log.length;
      send(s,words,true);
      const id=s.pendingReply.id;
      assert.equal(needsSceneModel(s,id),true,words);
      const request=buildSceneRequest(s,id);
      const scene=JSON.parse(request.prompt);
      assert.equal(scene.thisTurn.declaration,words);
      assert.deepEqual(scene.priorBonds,[{person:bond.person,relation:bond.relation,story:bond.story}]);
      assert.ok(!request.prompt.includes(b.story));
      assert.match(request.system,/원문을.*그대로 옮기/u);
      finishScene(s,id);
      assert.ok(s.log.slice(offset).every(line=>line.topic!=='recall.priorBond' && !line.text.includes(bond.story)),words);
      assert.ok(completedSceneTarget(s),words);
      assert.deepEqual(s.player.priorBonds,[bond,b]);
    }
  }
});

test('옛 세이브의 자동 회상은 일지에 보존하고, 재생성하거나 후속 대화에서 제외할 수 있다',()=>{
  const s=create();
  send(s,'라온아, 우리 어릴 때 기억나?');
  const old='남라온은 그 시절을 또렷이 기억하고 있다. 탑에 오르기 전, 두 사람을 이어 준 인연은 ‘소꿉친구’였다.\n\n옛 사연의 별빛 모래시계.';
  const action=s.log.findLast(line=>line.role==='player');
  s.log.splice(s.log.indexOf(action)+1,Infinity,{id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'gm',topic:'recall.priorBond',text:old});
  delete s.completedScene;
  const loaded=reload(s);
  const retry=completedSceneTarget(loaded);
  assert.equal(retry?.mode,'prose');
  const request=buildCompletedSceneRequest(loaded,retry);
  assert.ok(request.prompt.includes(a.story) && !request.prompt.includes('별빛 모래시계'));
  replaceCompletedScene(loaded,retry,{provider:'test',model:'test',text:JSON.stringify({gm:'라온이 다리 아래를 가리킨다.'})});
  assert.ok(loaded.log.some(line=>line.text==='라온이 다리 아래를 가리킨다.'));
  assert.ok(!loaded.log.some(line=>line.text===old));

  const original=reload(s);
  assert.equal(original.log.at(-1).text,old);
  assert.equal(JSON.stringify(recallScenes(original,'별빛 모래시계')).includes('별빛 모래시계'),false);
  send(original,'라온아, 오늘은 어디로 갈까?',true);
  const id=original.pendingReply.id;
  assert.ok(!buildSceneRequest(original,id).prompt.includes('별빛 모래시계'));
  finishScene(original,id);
  const chapter=buildChapterSummaryRequest(original,{fromTurn:1,toTurn:2,trigger:'manual'});
  assert.ok(!chapter.prompt.includes('별빛 모래시계'));
  assert.ok(original.log.some(line=>line.text===old));
  validateRecord(original);
});
