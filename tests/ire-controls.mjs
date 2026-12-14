import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {partyControls,partyMemberActionsHTML,partyPickerHTML} from '../dist/ui/party-controls.js';
import {renderPresenceIntelPanel,setPresenceConfirmation} from '../dist/ui/tactical-intel.js';

function pairAt(trust, travelTogether=false) {
  const state=createGame({name:'연두'},{firstMeeting:'채이레',travelTogether});
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1).id,
    baselines:[{name:'채이레',trust},{name:'위새봄',trust:100}]};
  return state;
}

test('채이레 신뢰 60까지는 동행 두 자리, 61부터 한 자리로 합류할 수 있다',()=>{
  for (const trust of [60,61]) {
    const state=pairAt(trust);
    for (const name of ['한솔','예림','다온']) changeParty(state,'join',name);
    const list=partyPickerHTML(state), detail=partyMemberActionsHTML(state,'채이레');
    const panel=renderPresenceIntelPanel(state);
    if (trust===60) {
      assert.match(list,/채이레 · 위새봄 동행/);
      assert.match(detail,/data-command="join" data-name="채이레"[^>]*disabled>두 사람 동행 시작/);
      assert.match(panel,/data-name="채이레" data-command="join"[^>]*disabled/);
    } else {
      assert.doesNotMatch(list,/채이레 · 위새봄 동행|위새봄 · 채이레 동행/);
      assert.match(detail,/data-command="join" data-name="채이레"[^>]*>이레만 동행 시작/);
      assert.doesNotMatch(detail,/disabled|두 사람|2자리가 필요/);
      assert.match(panel,/data-name="채이레" data-command="join">이레만 합류/);
      assert.doesNotMatch(panel,/함께 합류하는 인물|2자리가 필요/);
      assert.ok(changeParty(state,'join','채이레'));
      assert.deepEqual(state.partyMembers,['한솔','예림','다온','채이레']);
    }
  }
});

test('이레와 새봄이 함께 있을 때 수첩과 현장 카드에서 새봄만 먼저 보낼 수 있다',()=>{
  for (const travelling of [false,true]) {
    const state=pairAt(61,travelling);
    const command=travelling ? 'leave' : 'dismiss';
    assert.match(partyControls(state),/이레와 둘만 남으려면/);
    assert.match(partyMemberActionsHTML(state,'위새봄'),new RegExp('data-command="'+command+'" data-name="위새봄"[^>]*>새봄만 보내기'));
    assert.match(renderPresenceIntelPanel(state),new RegExp('data-name="위새봄" data-command="'+command+'">새봄만 보내기'));
    state.pendingReply={};
    assert.match(partyMemberActionsHTML(state,'위새봄'),/disabled>새봄만 보내기/);
    state.pendingReply=null;
    assert.ok(changeParty(state,command,'위새봄'));
    assert.deepEqual(partyRoster(state).present,['채이레']);
  }
});

test('새봄의 동행 종료 확인은 현재 신뢰를 따르고 파티 해산 확인에는 전원이 표시된다',()=>{
  for (const trust of [60,61]) {
    const state=pairAt(trust,true);
    const confirm={dataset:{}}, prompt={}, cancel={focus(){}}, row={};
    const panel={querySelector:key=>key.includes('party-change') ? confirm : key.includes('prompt') ? prompt : cancel};
    const card={dataset:{presencePerson:'위새봄'},querySelector:key=>key.includes('confirmation') ? panel : row};
    setPresenceConfirmation(card,'leave',state);
    assert.equal(confirm.dataset.command,'leave');
    if (trust===60) assert.match(prompt.textContent,/위새봄 · 채이레/);
    else {
      assert.equal(prompt.textContent,'위새봄만 먼저 보낼까요?');
      assert.equal(confirm.textContent,'새봄만 보내기');
    }
    setPresenceConfirmation(card,'disband',state);
    assert.match(prompt.textContent,/채이레 · 위새봄/);
    assert.equal(confirm.textContent,'파티 해산');
  }
});
