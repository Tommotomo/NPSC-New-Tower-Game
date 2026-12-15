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
import {changeParty,partyRoster} from '../dist/game/party.js';
const check=(s,name='남라온')=>characterAffinities(s).get(name);
const send=(s,text,ai=false)=>advanceScene(s,{kind:'act',text,expectedTurn:s.turn},ai);
const reload=s=>importGameBackup(exportGameBackup(s));
const a={person:'남라온',relation:'소꿉친구',trust:85,story:'둘이 열두 살 때 다리 밑에 작은 보물 상자를 묻었다.'};
const b={person:'모세',relation:'존경하는 상관',trust:75,story:'조용한 예배당에서 첫 임무를 받았다.'};
const create=(target=a.person)=>createGame({name:'여울',priorBonds:[a,b]},{firstMeeting:target});

test('생성 시 사전 인연별로 신뢰와 사연을 저장하고 첫 만남과 수첩에 표시한다',()=>{
  const s=reload(create());
  assert.deepEqual(s.player.priorBonds,[a,b]);
  assert.equal(check(s).trust,85);
  assert.equal(check(s).stage,'소꿉친구');
  assert.equal(check(s,b.person).trust,75);
  assert.equal(check(s,b.person).stage,'존경하는 상관');
  assert.ok(partyRoster(s).known.includes(b.person));
  assert.deepEqual(partyRoster(s).present,[a.person]);
  assert.ok(s.log[0].text.includes(a.story));
  assert.ok(!s.log[0].text.includes(b.story));
  assert.ok(!s.log.some(l=>l.role==='companion' && l.text.includes('저는 남라온')));
  const opening=buildRegenerateOpeningRequest(s);
  assert.deepEqual(JSON.parse(opening.prompt).priorBonds.map(row=>row.person),[a.person]);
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
  send(n,'라온아, 우리 어릴 때 기억나?');
  assert.ok(n.log.at(-1).text.includes(story));
  assert.ok(!n.log.at(-1).text.includes(a.story));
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

test('현재 상대의 과거만 전달하고 회상 답변은 잘못된 모델 대사로 덮어쓰지 않는다',()=>{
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
  assert.equal(needsSceneModel(s,s.pendingReply.id),false);
  finishScene(s,s.pendingReply.id,{provider:'test',model:'test',text:JSON.stringify({gm:'모세는 기억을 잃었다.'})});
  assert.ok(s.log.at(-1).text.includes(b.story));
  assert.ok(!s.log.at(-1).text.includes(a.story));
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
  send(s,'남라온, 나 기억나?');
  assert.equal(check(s).trust,85);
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
