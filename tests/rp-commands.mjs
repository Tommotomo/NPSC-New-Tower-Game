import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,discardPendingScene,finishScene,needsSceneModel,travelFromDeclaration} from '../dist/game/reply-turn.js';
import {describeRpCommands,readRpCommand,readRpCommands,RP_COMMANDS,rpCommandSpans} from '../dist/game/rp-commands.js';
import {fieldView} from '../dist/game/field-kit.js';
import {insertRpItemTemplate,rpCommandBadgesHTML,rpCommandHint,rpCommandTool,sceneWriter} from '../dist/ui/views.js';
import {createWorldScope} from '../dist/game/account-world.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';
import {localDeletedAnswer,localDeletedAnswerIsRecord} from '../dist/game/deleted-answer-local.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {changeParty} from '../dist/game/party.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {formatWorldClock} from '../dist/game/world-clock.js';

const start=()=>createGame({name:'백영원'},{firstMeeting:'사현서',travelTogether:true});
const send=(state,text,useAI=false)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},useAI);

test('the move command is read anywhere in the narration and removed from the scene text',()=>{
  const state=start();
  assert.equal(readRpCommand(state,'두 사람은 돛나루로 이동했다.'),null);
  const inside=readRpCommand(state,'*두 사람은 짐을 챙겨 길을 나섰다. /이동 돛나루*');
  assert.equal(inside.place,'sailport');
  assert.equal(inside.text,'*두 사람은 짐을 챙겨 길을 나섰다.*');
  assert.equal(readRpCommand(state,'/이동 돛나루로 가자').text,'');
  assert.equal(readRpCommand(state,'바다 냄새를 따라 걷는다 /이동 3층').place,'tower3');
  assert.equal(readRpCommand(state,'/이동 문턱도시').place,'tower0');
  assert.equal(readRpCommand(state,'/이동 허수아비 둑 *둑길을 걷는다*').district,'orchardfold.scarecrows');
  assert.match(readRpCommand(state,'/이동').error,/갈 곳을 적어/);
  assert.match(readRpCommand(state,'/이동 없는곳').error,/찾지 못했어/);
  assert.match(readRpCommand(state,'/이동 돛나루 /이동 노을쇠').error,/하나만/);
  assert.equal(readRpCommand(state,'주소는 a/이동b'),null);
  assert.equal(travelFromDeclaration(state,'아무 말 /이동 돛나루'),'sailport');
});

test('the command always moves, even through unvisited towns, while stay mode is on, and with prose that would not count as travel',()=>{
  const state=start();
  state.ui.stay=true;
  send(state,'*두 사람은 잠시 숨을 고른다. /이동 돛나루*');
  assert.equal(state.place,'sailport');
  const player=state.log.findLast(line=>line.role==='player');
  assert.equal(player.text,'*두 사람은 잠시 숨을 고른다.*');
  assert.equal(player.sceneAction,'move');
  assert.match(state.log.find(line=>line.role==='system' && /→ 돛나루/u.test(line.text)).text,/노을쇠/);
  validateRecord(state);
  send(state,'/이동 사과울');
  assert.equal(state.place,'orchardfold');
  send(state,'/이동 허수아비 둑 *둑길로 내려선다*');
  assert.equal(state.tower.district,'orchardfold.scarecrows');
  send(state,'/이동 어귀');
  assert.equal(state.tower.district ?? null,null);
  assert.throws(()=>send(state,'/이동 사과울'),/이미 사과울에 있어/);
  assert.throws(()=>send(state,'/이동 50층'),/49층 조우/);
  validateRecord(state);
});

test('the command works with the model on and the hint above the composer previews it',()=>{
  const state=start();
  send(state,'/이동 노을쇠 *짐을 고쳐 멘다*',true);
  assert.ok(state.pendingReply);
  assert.equal(state.pendingReply.scene.place,'redforge');
  state.ui.draft='/이동 돛나루';
  assert.match(rpCommandHint(state),/돛나루로 옮긴다/);
  state.ui.draft='/';
  assert.match(rpCommandHint(state),/명령<\/b> 단추/);
  state.ui.draft='/이동 없는곳';
  assert.match(rpCommandHint(state),/찾지 못했어/);
});

test('the command menu includes scene actions and an out-of-character question',()=>{
  const state=start();
  assert.deepEqual(RP_COMMANDS.map(row=>row.name),['이동','대기','휴식','숙박','조사','동행','작별','호감도','신뢰','관계','상태','지시','퀘스트','아이템','치트','ooc-']);
  assert.equal(readRpCommands(state,'*차를 마신다* /대기 1시간 30분').wait,90);
  assert.equal(readRpCommands(state,'/대기 두 시간').wait,120);
  assert.match(readRpCommands(state,'/대기 30시간').error,/24시간/);
  assert.equal(readRpCommands(state,'/휴식 6시').rest,6);
  assert.equal(readRpCommands(state,'/휴식').rest,8);
  assert.equal(readRpCommands(state,'/숙박').inn,true);
  assert.equal(readRpCommands(state,'/조사 *벽을 더듬는다*').text,'*벽을 더듬는다*');
  assert.deepEqual(readRpCommands(state,'/작별 사현서와 *손을 흔든다*').party,[{action:'leave',name:'사현서'}]);
  assert.equal(readRpCommands(state,'/호감도 사현서').affinity,'사현서');
  const direction=readRpCommands(state,'/지시 분위기를 차분하게 *걷는다*');
  assert.equal(direction.direction,'분위기를 차분하게');
  assert.equal(direction.text,'*걷는다*');
  const bareQuest=readRpCommands(state,'*고개를 끄덕인다.* /퀘스트');
  assert.deepEqual(bareQuest.quest,{note:''});
  assert.equal(bareQuest.text,'*고개를 끄덕인다.*');
  const notedQuest=readRpCommands(state,'/퀘스트 잃어버린 밀가루 자루 찾기 *장을 살펴본다*');
  assert.deepEqual(notedQuest.quest,{note:'잃어버린 밀가루 자루 찾기'});
  assert.equal(notedQuest.text,'*장을 살펴본다*');
  assert.match(describeRpCommands(bareQuest),/지금 대화 맥락을 퀘스트로 등록한다/);
  assert.match(readRpCommands(state,'/이동 돛나루 /대기 1시간').error,/하나만/);
  assert.match(readRpCommands(state,'/휴식 /동행 사현서').error,/함께 쓸 수 없어/);
  assert.match(readRpCommands(state,'/휴식 /퀘스트').error,/함께 쓸 수 없어/);
});

test('wait, inspect, sheet, affinity, party and direction commands drive the turn and keep a valid record',()=>{
  const state=start();
  const before=state.clock.elapsedMinutes;
  send(state,'*창밖을 본다* /대기 2시간');
  assert.equal(state.clock.elapsedMinutes-before,120);
  assert.match(state.log.at(-1).text,/^시간 경과 · /u);
  send(state,'/조사');
  assert.equal(state.log.findLast(line=>line.role==='player').sceneAction,'inspect');
  send(state,'/상태');
  assert.match(state.log.at(-1).text,/인물 시트/);
  send(state,'/호감도 사현서');
  assert.match(state.log.at(-1).text,/관계 단계/);
  send(state,'/작별 사현서 *손을 흔든다*');
  assert.deepEqual(state.partyMembers,[]);
  assert.throws(()=>send(state,'/작별 사현서'),/일행이 아니야/);
  send(state,'/동행 사현서');
  assert.deepEqual(state.partyMembers,['사현서']);
  send(state,'/휴식');
  assert.match(formatWorldClock(state),/08:00/);
  validateRecord(state);
  send(state,'*길을 걷는다* /지시 묘사를 짧게',true);
  const player=state.pendingReply.scene.log.find(line=>line.role==='player');
  assert.equal(player.text,'*길을 걷는다*');
  assert.equal(player.direction,'묘사를 짧게');
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.thisTurn.direction,'묘사를 짧게');
  assert.match(buildSceneRequest(state,state.pendingReply.id).system,/thisTurn\.direction은 플레이어가 진행자에게만 남긴 지시다/);
  const inn=createGame({name:'숙박 검수'});
  send(inn,'/숙박');
  assert.match(inn.log.at(-1).text,/숙박/);
  validateRecord(inn);
});

test('the composer offers a command button and draws badges behind command words',()=>{
  const state=start();
  const tool=rpCommandTool(state);
  assert.match(tool,/data-act="rp-command-menu"/);
  assert.equal((tool.match(/data-act="rp-command-insert"/gu)||[]).length,RP_COMMANDS.length);
  assert.match(tool,/data-command="ooc- "[^>]*><span class="rp-badge is-menu">ooc-<\/span>/);
  assert.match(sceneWriter(state),/class="composer-tools"[\s\S]*data-act="rp-command-menu"[\s\S]*data-act="rp-ooc-open"[\s\S]*data-composer-badges/);
  assert.match(tool,/<button type="button"[^>]*data-act="rp-ooc-open"[^>]*aria-haspopup="dialog"/);
  assert.match(rpCommandTool({...state,pendingReply:{}}),/data-act="rp-ooc-open"[^>]* disabled>/);
  const text='*길을 나선다. /이동 돛나루* /대기';
  assert.deepEqual(rpCommandSpans(state,text).map(span=>[text.slice(span.start,span.end),span.bad]),[['/이동 돛나루',false],['/대기',true]]);
  const badges=rpCommandBadgesHTML(state,text);
  assert.match(badges,/<mark class="rp-badge" data-command="이동">\/이동 돛나루<\/mark>/);
  assert.match(badges,/<mark class="rp-badge is-bad" data-command="대기">\/대기<\/mark>/);
  assert.equal(badges.replace(/<[^>]+>/gu,'').replace('\u200b',''),text.replace(/&/gu,'&amp;'));
});

test('/치트는 기존 물품 이름과 선택 수량을 읽어 명령 메뉴, 미리보기, 배지에 표시한다',()=>{
  const state=start();
  const name='작은 회복약';
  for (const suffix of ['',' 2개',' 2 개',' 2',' ２ 개']) {
    const quantity=suffix ? 2 : 1;
    for (const shown of [name,'［ 작은 회복약 ］','「작은 회복약」']) {
      const text='/치트 '+shown+suffix;
      assert.deepEqual(readRpCommands(state,text),{itemGrant:{name,quantity},text:'',party:[]});
    }
  }
  assert.deepEqual(readRpCommands(state,'/ 치트 [점검 물품 2]').itemGrant,{name:'점검 물품 2',quantity:1});
  assert.equal(readRpCommands(state,'/치트 '+name+' 99개').itemGrant.quantity,99);
  const text='/치트 '+name+' 2개';
  state.ui.draft=text;
  assert.match(rpCommandTool(state),/data-command="\/치트 "/u);
  assert.match(rpCommandHint(state),/작은 회복약.*2개를 가방에 추가한다/u);
  assert.deepEqual(rpCommandSpans(state,text),[{start:0,end:text.length,command:'치트',bad:false}]);
  assert.match(rpCommandBadgesHTML(state,text),/<mark class="rp-badge" data-command="치트">\/치트 작은 회복약 2개/u);
});

test('/치트는 양의 정수 수량과 단독 입력만 허용하고 장면 밖 질문은 그대로 둔다',()=>{
  const state=start();
  const command='/치트 작은 회복약';
  for (const suffix of [' 0',' -3개',' 100 개',' 1.5개',' 2e1',' Infinity']) {
    assert.match(readRpCommands(state,command+suffix).error,/1~99.*정수/u);
  }
  assert.match(readRpCommands(state,'/치트').error,/물품 이름/u);
  assert.match(readRpCommands(state,command+' | 수량=2').error,/이름 뒤에 수량만/u);
  for (const text of [
    '*소지품을 살핀다.* '+command,command+' /조사',command+' /아이템 작은 회복약',
    command+'\n짐을 챙긴다.',command+' *짐을 챙긴다*',
  ]) assert.match(readRpCommands(state,text).error,/나눠서 보내/u,text);
  assert.deepEqual(readRpCommands(state,'ooc- '+command),{ooc:command,text:'',party:[]});
  assert.deepEqual(rpCommandSpans(state,command+' 0'),[{start:0,end:'/치트'.length,command:'치트',bad:true}]);
});

test('/아이템은 명령 목록과 입력 미리보기에 나타나고 구매품 이름과 선택 항목을 읽는다',()=>{
  const state=start();
  const name='작은 회복약';
  const text='/아이템 '+name+' | 수량=2 | 분류=무기 | 세부분류=단검 | 설명=손잡이가 길다. | 옵션=무게=1 | 턴=12';
  assert.deepEqual(readRpCommands(state,'/아이템 '+name),{itemRecovery:{name},text:'',party:[]});
  assert.deepEqual(readRpCommands(state,text).itemRecovery,{
    name,quantity:2,category:'무기',subcategory:'단검',description:'손잡이가 길다.',optionText:'무게=1',turn:12,
  });
  assert.deepEqual(readRpCommands(state,'/아이템 '+name+' | 강화=+3 | 턴=0').itemRecovery,{name,optionText:'+3',turn:0});
  assert.match(rpCommandTool(state),/data-command="\/아이템 "/u);
  state.ui.draft=text;
  assert.match(rpCommandHint(state),/12턴 장면 · 「작은 회복약」 ×2/u);
  assert.deepEqual(rpCommandSpans(state,text),[{start:0,end:text.length,command:'아이템',bad:false}]);
  assert.match(rpCommandBadgesHTML(state,text),/<mark class="rp-badge" data-command="아이템">\/아이템 작은 회복약/u);
});

test('a bare item command shows the template and inserts an editable draft with its required name selected',()=>{
  const state=start();
  const template='/아이템 [이름] | 수량= | 분류= | 세부분류= | 설명= | 옵션= | 턴=';
  for (const bare of ['/아이템',' / 아이템 ']) {
    state.ui.draft=bare;
    const hint=rpCommandHint(state);
    assert.ok(hint.includes(template));
    assert.match(hint,/type="button"[^>]*data-act="rp-item-template"[^>]*>양식 넣기/);
    assert.equal(state.ui.draft,bare);
    assert.ok(readRpCommands(state,bare)?.error);
    assert.equal(rpCommandSpans(state,bare)[0].bad,false);
    const field={
      value:bare,
      focus(){this.focused=true;},
      setSelectionRange(start,end){this.selection=this.value.slice(start,end);},
      dispatchEvent(event){
        assert.equal(event.type,'input');
        assert.equal(event.bubbles,true);
        assert.equal(this.focused,true);
        assert.equal(this.selection,'[이름]');
        state.ui.draft=this.value;
      },
    };
    assert.equal(insertRpItemTemplate(field),true);
    assert.equal(field.value,template);
    assert.equal(state.ui.draft,template);
    assert.throws(()=>send(state,template),/물품 이름/);
    assert.equal(insertRpItemTemplate(field),false);
  }
  const edited=template.replace('[이름]','방수 망토').replace('설명=','설명=비를 튕겨 내는 망토');
  assert.deepEqual(readRpCommands(state,edited).itemRecovery,{name:'방수 망토',description:'비를 튕겨 내는 망토'});
  assert.deepEqual(readRpCommands(state,'/ 아이템 방수 망토').itemRecovery,{name:'방수 망토'});
  assert.deepEqual(readRpCommands(state,'/아이템 [경화백동 반지]').itemRecovery,{name:'경화백동 반지'});
  assert.deepEqual(readRpCommands(state,'/아이템 ［ 경화백동 반지 ］').itemRecovery,{name:'경화백동 반지'});
  assert.deepEqual(readRpCommands(state,'/아이템 「경화백동 반지」').itemRecovery,{name:'경화백동 반지'});
  assert.equal(insertRpItemTemplate({value:'*장을 둘러본다.* /아이템'}),false);
});

test('/아이템은 다른 행동과 나눠 보내고 이름, 수량, 턴, 선택 항목을 검증한다',()=>{
  const state=start();
  const command='/아이템 작은 회복약';
  for (const text of ['*가방을 연다* '+command,command+' *가방을 연다*',
    command+'\n자리를 떠난다.',command+' /대기 10분',command+' /동행 채이레',
    '/대기 10분 '+command,command+' '+command,command+'을 꺼낸다']) {
    assert.match(readRpCommands(state,text).error,/나눠서 보내/u,text);
  }
  for (const [text,message] of [
    ['/아이템',/물품 이름/u], ['/아이템 | 수량=2',/물품 이름/u], ['/아이템 ［이름］',/물품 이름/u], ['/아이템 '+'나'.repeat(41),/40자/u],
    [command+' | 수량=0',/1~99/u], [command+' | 수량=100',/1~99/u], [command+' | 수량=1.5',/1~99/u],
    [command+' | 턴=-1',/0 이상/u], [command+' | 턴=9007199254740992',/0 이상/u],
    [command+' | 분류=모르는종류',/분류는/u], [command+' | 세부분류='+'나'.repeat(25),/24자/u],
    [command+' | 설명='+'나'.repeat(241),/240자/u], [command+' | 옵션='+'나'.repeat(161),/160자/u],
    [command+' | 설명',/항목=값/u], [command+' | 아이디=무기',/항목=값/u],
    [command+' | 수량=1 | 수량=2',/한 번만/u], [command+' | 옵션=깃털 | 강화=+3',/한 번만/u],
  ]) assert.match(readRpCommands(state,text).error,message,text);
  assert.deepEqual(rpCommandSpans(state,command+' | 수량=0'),[{start:0,end:'/아이템'.length,command:'아이템',bad:true}]);
  assert.equal(readRpCommands(state,'ooc- '+command+'을 어떻게 써?').ooc,command+'을 어떻게 써?');
});

test('/퀘스트 registers the current conversation context as an active quest in both local and AI modes',()=>{
  // 1. 오프라인(로컬) 모드: 직전 대화 맥락에서 동적 퀘스트 자동 생성 및 수락
  const local=start();
  local.log.push({
    id:'dlg-1',role:'gm',place:local.place,turn:local.turn,speaker:'사현서',
    text:'사현서: "종문성 북쪽 창고에 두고 온 회계 장부를 오늘 안에 찾아다 줘."',
  });
  send(local,'/퀘스트');
  validateRecord(local);
  const localQuests=fieldView(local).quests.filter(q=>q.dynamic && q.status==='active');
  assert.equal(localQuests.length,1);
  assert.match(localQuests[0].objective,/회계 장부/);
  assert.equal(localQuests[0].issuer,'사현서');
  assert.match(local.log.findLast(l=>l.role==='system' && l.questEvent)?.text,/^새 의뢰 수락 · /);

  // 2. AI 모드: thisTurn.questCommand와 시스템 규칙을 전달하고, 모델의 questUpdates로 실제 퀘스트 등록
  const ai=start();
  ai.log.push({
    id:'dlg-2',role:'gm',place:ai.place,turn:ai.turn,speaker:'사현서',
    text:'사현서: "밀 다리 아래 부서진 수문을 함께 점검해 보자."',
  });
  send(ai,'*알겠다고 답한다.* /퀘스트 수문 점검',true);
  const req=buildSceneRequest(ai,ai.pendingReply.id);
  const prompt=JSON.parse(req.prompt);
  assert.deepEqual(prompt.thisTurn.questCommand,{requested:true,note:'수문 점검'});
  assert.match(req.system,/thisTurn\.questCommand는 플레이어가 \/퀘스트 명령으로/);
  const aiPayload=JSON.stringify({
    gm:'두 사람은 밀 다리 아래 수문을 살피기로 뜻을 모았다.',
    questUpdates:[{
      action:'accept',questId:null,name:'밀 다리 수문 점검',
      objective:'밀 다리 아래 부서진 수문을 찾아 상태를 점검한다.',
      issuer:'사현서',description:'사현서와 함께 밀 다리 아래 수문을 점검하는 의뢰.',
      steps:['밀 다리 아래 수문 확인','점검 결과 정리'],step:null,completed:false,
      coins:15,returnTo:'bellgate',rewardItem:null,
      evidence:'두 사람은 밀 다리 아래 수문을 살피기로 뜻을 모았다.',
    }],
  });
  finishScene(ai,ai.pendingReply.id,{text:aiPayload});
  validateRecord(ai);
  const aiQuest=fieldView(ai).quests.find(q=>q.dynamic && q.name==='밀 다리 수문 점검');
  assert.ok(aiQuest && aiQuest.status==='active');
  assert.equal(aiQuest.rewardAmount,15);

  // 3. AI가 questUpdates를 누락해도 /퀘스트 폴백으로 반드시 실제 퀘스트 등록 (companion 대사 로그 포함)
  const fallback=start();
  fallback.log.push({
    id:'dlg-3',role:'companion',place:fallback.place,turn:fallback.turn,speaker:'사현서',
    text:'지하 저장고에서 이상한 소리가 들린다던데 확인해 볼까?',
  });
  send(fallback,'/퀘스트',true);
  const emptyPayload=JSON.stringify({
    gm:'사현서는 고개를 끄덕이며 등불을 챙겼다.',
    questUpdates:[],
  });
  finishScene(fallback,fallback.pendingReply.id,{text:emptyPayload});
  validateRecord(fallback);
  const fbQuests=fieldView(fallback).quests.filter(q=>q.dynamic && q.status==='active');
  assert.equal(fbQuests.length,1);
  assert.match(fbQuests[0].objective,/지하 저장고/);
  assert.equal(fbQuests[0].issuer,'사현서');
});

const relation=(s,name='남라온')=>characterAffinities(s).get(name);
const reload=s=>importGameBackup(exportGameBackup(s));

test('/관계는 이름과 관계만 뱃지로 표시하고 서술과 진행자 지시를 구분한다',()=>{
  const s=start();
  const text='*손을 잡는다. /관계 남라온 연인* /지시 두 사람의 표정에 집중';
  const read=readRpCommands(s,text);
  assert.deepEqual(read.relationship,{person:'남라온',value:'연인'});
  assert.equal(read.text,'*손을 잡는다.*');
  assert.equal(read.direction,'두 사람의 표정에 집중');
  assert.match(describeRpCommands(read),/남라온과의 관계를 「연인」으로 확정/u);
  assert.match(rpCommandTool(s),/data-command="\/관계 "[^>]*>.*?\/관계 남라온 연인/su);
  assert.match(rpCommandBadgesHTML(s,text),/data-command="관계">\/관계 남라온 연인<\/mark>/u);
  s.ui.draft='/관계 남라온 연인';
  assert.match(rpCommandHint(s),/남라온과의 관계.*연인/u);
  changeParty(s,'meet','등불지기 서리');
  assert.deepEqual(readRpCommands(s,'/관계 등불지기 서리 가까운 친구').relationship,{person:'등불지기 서리',value:'가까운 친구'});
  assert.ok(!readRpCommands(s,'ooc- /관계 남라온 연인 이게 뭐야?').relationship);
});

test('/관계 남라온 연인은 신뢰 55인 동료를 두 서술 모드에서 즉시 연인으로 기록하고 신뢰를 연인 바닥값 60으로 올려 수첩과 저장본에 남긴다',()=>{
  for (const ai of [false,true]) {
    const original=createGame({name:'이솔'},{firstMeeting:'남라온'});
    original.log.push({role:'system',id:crypto.randomUUID(),turn:original.turn,place:original.place,
      text:'남라온 선물',giftAction:{person:'남라온',points:55,bypassDailyCap:true}});
    const s=reload(original);
    s.ui.rpFocus=ai;
    s.ui.draft='/관계 남라온 연인';
    assert.equal(relation(s).stage,'동료');
    assert.equal(relation(s).trust,55);
    send(s,s.ui.draft,ai);
    if (ai) {
      validateRecord(s);
      assert.equal(needsSceneModel(s,s.pendingReply.id),false);
      finishScene(s,s.pendingReply.id);
    }
    assert.equal(s.ui.draft,'');
    assert.equal(s.clock.elapsedMinutes,original.clock.elapsedMinutes);
    assert.deepEqual(s.partyMembers,[]);
    assert.equal(s.log.filter(l=>l.rpChange?.person==='남라온').length,1);
    assert.equal(s.log.findLast(l=>l.role==='player').text.includes('/관계'),false);
    const saved=reload(s);
    assert.equal(relation(saved).stage,'연인');
    assert.equal(relation(saved).confirmed,'연인');
    assert.equal(relation(saved).trust,60);
    assert.equal(relation(saved).score,60);
    assert.match(renderClimberBook(saved,'quest',{person:'남라온'}),/ds-badge--status[^>]*>연인</u);
    const retry=structuredClone(saved);
    deleteTurnAnswer(retry,turnAnswerTarget(retry,retry.turn));
    const declaration=retry.log.findLast(l=>l.role==='player');
    assert.equal(localDeletedAnswerIsRecord(retry,declaration),true);
    assert.match(localDeletedAnswer(retry,declaration)[0].text,/관계 단계 · 연인/u);
    send(saved,'/호감도 남라온');
    assert.match(saved.log.at(-1).text,/관계 단계 · 연인/u);
    rewindToBeforeTurn(s,turnRewindTarget(s,s.turn));
    assert.equal(relation(s).stage,'동료');
    assert.equal(relation(s).trust,55);
  }
});

test('/관계와 함께 쓴 RP에서 모델은 관계를 덮어쓸 수 없고 나머지 변경은 적용된다',()=>{
  const s=createGame({name:'이솔'},{firstMeeting:'남라온'});
  s.ui.rpFocus=true;
  const words='*손을 잡는다.* /관계 남라온 연인 /지시 배경 묘사는 짧게';
  send(s,words,true);
  assert.equal(relation(s).confirmed,null);
  discardPendingScene(s,s.pendingReply.id);
  assert.equal(relation(s).confirmed,null);
  send(s,words,true);
  const id=s.pendingReply.id;
  assert.equal(needsSceneModel(s,id),true);
  const {system,prompt}=buildSceneRequest(s,id);
  const q=JSON.parse(prompt);
  assert.match(system,/thisTurn\.relationshipCommand/);
  assert.deepEqual(q.thisTurn.relationshipCommand,{person:'남라온',value:'연인'});
  assert.equal(q.thisTurn.direction,'배경 묘사는 짧게');
  assert.ok(q.confirmedRelationships.some(row=>row.person==='남라온' && row.relationship==='연인'));
  const other='이솔의 직업은 약초꾼이 됐다.';
  const conflict='이솔과 남라온은 동료가 되었다.';
  finishScene(s,id,{provider:'test',model:'test',text:JSON.stringify({version:1,scene:[{gm:conflict+' '+other}],
    updates:[{field:'relationship',person:'남라온',value:'동료',evidence:conflict},{field:'job',person:null,value:'약초꾼',evidence:other}],
    partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null})});
  assert.equal(s.log.filter(l=>l.rpChange?.field==='relationship').length,1);
  assert.equal(relation(s).stage,'연인');
  assert.ok(s.log.some(l=>l.rpChange?.field==='job' && l.rpChange.value==='약초꾼'));
  validateRecord(s);
});

test('/관계는 떨어져 있는 인물의 관계를 바꾸고 잘못된 명령은 턴을 진행하지 않는다',()=>{
  const s=start();
  const before=structuredClone(s);
  for (const text of ['/관계','/관계 남라온','/관계 남라온 모르는관계','/관계 엉뚱한이름 연인','/관계 백영원 연인',
    '/관계 남라온 연인 /관계 사현서 친구','/호감도 남라온 /관계 남라온 연인','/관계 남라온 헤어진 사이']) {
    assert.throws(()=>send(s,text));
    assert.deepEqual(s,before);
  }
  send(s,'/관계 남라온 연인');
  assert.deepEqual(s.scenePeople,before.scenePeople);
  assert.deepEqual(s.partyMembers,before.partyMembers);
  assert.equal(relation(s).stage,'연인');
  assert.throws(()=>send(s,'/관계 남라온 연인'),/이미/u);
  for (const value of ['약혼자','부부','헤어진 사이','친구']) {
    send(s,'/관계 남라온 '+value);
    assert.equal(relation(s).stage,value);
  }
  validateRecord(s);
});

test('/관계도 같은 세계의 다른 등반자와 맺은 약혼을 존중한다',()=>{
  const worldScope=createWorldScope();
  const first=createGame({name:'가람'},{firstMeeting:'남라온',worldScope,worldStartMode:'custom',worldStartDate:'2026-12-01'});
  send(first,'/관계 남라온 약혼자');
  const second=createGame({name:'이솔'},{firstMeeting:'남라온',worldScope,worldStartMode:'continue'});
  assert.throws(()=>send(second,'/관계 남라온 연인',true),/약혼/u);
  assert.equal(second.turn,0);
  assert.ok(!second.pendingReply);
  assert.equal(relation(second).confirmed,null);
  assert.equal(relation(first).stage,'약혼자');
});
