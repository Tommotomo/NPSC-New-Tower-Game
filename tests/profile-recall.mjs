import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene,completedSceneTarget,buildCompletedSceneRequest} from '../dist/game/reply-turn.js';
import {recallProfile} from '../dist/game/profile-memory.js';
import {playerContext} from '../dist/game/narration.js';
import {SCENE_LIMIT} from '../dist/game/model-limits.js';
import {PROFILE_FIELDS,SHEET_FIELDS} from '../dist/game/player-profile.js';

const surround=paragraph=>'앞 문단. '+'봄'.repeat(900)+'\n\n'+paragraph+'\n\n'+'겨울'.repeat(500)+' 뒷 문단.';
const ask=(state,text,options={})=>{
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
  const request=buildSceneRequest(state,state.pendingReply.id,options);
  assert.ok(request.system.length+request.prompt.length<=SCENE_LIMIT-(options.reserveTotal||0));
  return JSON.parse(request.prompt);
};
const start=input=>createGame({name:'서연',...input},{firstMeeting:'사현서',travelTogether:true});

test('첫만남, 첫 만남, 처음 만났을 때는 제목과 본문 전체를 길이 제한 없이 한 번만 보낸다',()=>{
  const paragraph='[첫 만남]\n\n비가 오던 날 종문성에서 마주쳤다.\n'+'낡은 우산을 먼저 내밀었다. '.repeat(70)+'끝내 이름은 묻지 않았다.';
  assert.ok(paragraph.length>800);
  for (const query of ['첫만남.','우리 첫 만남을 기억해?','우리가 처음 만났을 때는?']) {
    const s=start({sheet:{relationships:surround(paragraph)}});
    const before=structuredClone(s.player);
    const scene=ask(s,query);
    assert.equal(scene.player.sheet.relationships,paragraph);
    assert.equal(JSON.stringify(scene).split('끝내 이름은 묻지 않았다.').length,2);
    assert.ok(scene.player.excerptedFields.includes('relationships'));
    assert.equal(scene.thisTurn.declaration,query);
    assert.deepEqual(s.player,before);
    assert.doesNotMatch(JSON.stringify(s.log),/낡은 우산/);
  }
});

test('제목·상대·같이 나온 단어로 문단 하나만 고르며 다른 설정이나 개인 기록을 NPC 기억에 복사하지 않는다',()=>{
  const matched='## 사현서와 첫만남\n두 사람은 청금석 열쇠를 나누어 가졌다.\n그날의 암호는 청록빛.';
  const s=start({description:surround('첫만남 이야기를 자주 한다.'),
    sheet:{background:surround('[차무연과 첫만남]\n다른 비밀.\n'+matched+'\n[다른 사건]\n어두운 복도.')}});
  const scene=ask(s,'현서야, 첫 만남에 나눠 가진 청금석을 기억하니?');
  assert.equal(scene.player.sheet.background,matched);
  assert.doesNotMatch(JSON.stringify(scene),/다른 비밀|어두운 복도/);
  assert.doesNotMatch(JSON.stringify([scene.characterMemories,scene.previousTurns,scene.recalledScenes]),/청록빛/);
});

test('제목 아래의 여러 줄과 목록은 이어 읽고, 한 줄씩 분리한 설정은 필요한 한 줄만 고른다',()=>{
  const notes='첫만남.\n- 다리를 건너기 전이었다.\n- 내 이름이 적힌 책을 돌려주었다.';
  const s=start({sheet:{notes:surround(notes+'\n[이후]\n그 뒤의 일은 비밀이다.')}});
  assert.equal(ask(s,'첫 만남은 언제였지?').player.sheet.notes,notes);
  const fact='마노 반지가 햇살이 비칠 때만 붉어진다.';
  const line=start({description:'여름'.repeat(380)+'\n'+fact+'\n'+'가을'.repeat(370)});
  assert.equal(ask(line,'마노반지를 자세히 본다.').player.profile,fact);
});

test('인사와 동료 이름만으로는 긴 과거사를 꺼내지 않는다',()=>{
  const actor={name:'서연',sheet:{background:surround('사현서는 그날 기차역으로 갔다.')}};
  assert.equal(recallProfile(actor,{query:'현서야, 안녕!',addressed:'사현서',present:['사현서'],recent:'사현서가 고개를 끄덕인다.'}),null);
});

test('모든 프로필 서술란과 거처 상세에서 키워드를 찾고, 짧은 항목과 원문은 유지한다',()=>{
  const passage='빛나는 유리 구슬에 담긴 비밀은 봄눈이었다.';
  for (const field of [...PROFILE_FIELDS,...SHEET_FIELDS].filter(f=>f.multiline)) {
    const value=surround(passage);
    const top=PROFILE_FIELDS.includes(field);
    const s=start(top?{[field.key]:value}:{sheet:{[field.key]:value}});
    const scene=ask(s,'유리구슬을 꺼내 본다.');
    const target=top?scene.player:scene.player.sheet;
    assert.equal(target[field.key==='description'?'profile':field.key],passage,field.key);
  }
  const home=start({homeDetail:surround(passage),sheet:{speech:'문장을 짧게 맺는다.'}});
  const scene=ask(home,'유리구슬은 어디 있지?');
  assert.ok(scene.homeCity.includes(passage));
  assert.doesNotMatch(scene.homeCity,/앞 문단|뒷 문단/);
  assert.equal(scene.player.sheet.speech,'문장을 짧게 맺는다.');
  assert.equal(home.player.homeDetail,surround(passage));
});

test('직전 공개 발화를 이어받되 현재 입력을 우선하고 비공개 발화는 제외한다',()=>{
  const a='[물망초]\n창가의 푸른 꽃은 누나가 남겨 주었다.';
  const b='[모래시계]\n모래가 바닥나기 전에 돌아오기로 했다.';
  const state=()=>start({sheet:{notes:surround(a+'\n\n'+b)}});
  const s=state();
  s.log.push({id:'prompt',role:'companion',speaker:'사현서',turn:0,place:s.place,text:'그 물망초를 기억합니까?'});
  assert.equal(ask(structuredClone(s),'응.').player.sheet.notes,a);
  assert.equal(ask(structuredClone(s),'그 모래시계를 꺼낸다.').player.sheet.notes,b);
  s.log.at(-1).audience='player';
  assert.doesNotMatch(ask(s,'응.').player.sheet.notes,/누나가 남겨/);
});

test('일반 인사에는 긴 서술을 압축하고 프로필 편집·재생성 시 해당 시점의 원문으로 다시 찾는다',()=>{
  const state=start({sheet:{notes:surround('자수정은 반지에 박혀 있다.')}});
  assert.equal(recallProfile(state.player,{query:'안녕, 오늘은 어때?'}),null);
  const baseline=playerContext(state.player,1).sheet.notes;
  const quiet=ask(structuredClone(state),'안녕, 오늘은 어때?').player.sheet.notes;
  assert.ok(quiet.length<baseline.length && quiet.startsWith('앞 문단') && quiet.endsWith('뒷 문단.'));
  updatePlayerProfile(state,{sheet:{notes:surround('자수정은 사실 브로치에 박혀 있다.')}});
  const pending=ask(state,'자수정을 살펴본다.');
  assert.equal(pending.player.sheet.notes,'자수정은 사실 브로치에 박혀 있다.');
  finishScene(state,state.pendingReply.id,{text:JSON.stringify({gm:'보석에 빛이 내려앉았다.'}),model:'test',provider:'test'});
  const restored=restoreRecord(JSON.parse(JSON.stringify(state)));
  const again=buildCompletedSceneRequest(restored,completedSceneTarget(restored));
  assert.equal(JSON.parse(again.prompt).player.sheet.notes,pending.player.sheet.notes);
});

test('요청이 길어도 관련 문단을 우선하고 한 문단조차 담을 수 없으면 키워드 주변을 남긴다',()=>{
  const fact='수정나비의 이름은 초승달이다.';
  for (const size of [3200,40000]) {
    const passage='눈'.repeat(size)+fact+'해'.repeat(size);
    const s=start({sheet:{notes:surround(passage)}});
    const scene=ask(s,'수정나비를 부른다.',{reserveTotal:2200});
    assert.ok(scene.player.sheet.notes.includes(fact));
    if (size===3200) assert.equal(scene.player.sheet.notes,passage);
    assert.equal(s.player.sheet.notes,surround(passage));
  }
});
