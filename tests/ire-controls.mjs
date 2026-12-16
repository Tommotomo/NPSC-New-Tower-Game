import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {partyControls,partyMemberActionsHTML,partyPickerHTML,readPartyAction} from '../dist/ui/party-controls.js';
import {renderPresenceIntelPanel,setPresenceConfirmation} from '../dist/ui/tactical-intel.js';

function pairAt(trust, travelTogether=false) {
  const state=createGame({name:'연두'},{firstMeeting:'채이레',travelTogether});
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1).id,
    baselines:[{name:'채이레',trust},{name:'위새봄',trust:100}]};
  return state;
}

function partyButton(html,name,command) {
  return [...html.matchAll(/<button\b[^>]*>/gu)].find(([button]) =>
    button.includes('data-name="'+name+'"') && button.includes('data-command="'+command+'"'))?.[0] || '';
}

test('신뢰와 무관하게 한 명 또는 두 명을 초대할 수 있고, 한 자리에는 한 명만 합류할 수 있다',()=>{
  for (const trust of [60,61]) {
    const state=pairAt(trust);
    for (const name of ['채이레','위새봄']) {
      const detail=partyMemberActionsHTML(state,name);
      const panel=renderPresenceIntelPanel(state);
      assert.match(detail,new RegExp(name+'만 동행 시작'));
      assert.match(panel,new RegExp(name+'만 합류'));
      for (const html of [detail,panel]) {
        assert.ok(partyButton(html,name,'join-only'));
        assert.ok(partyButton(html,name,'join-pair'));
        assert.doesNotMatch(partyButton(html,name,'join-pair'),/disabled/);
      }
    }
    for (const name of ['한솔','예림','다온']) changeParty(state,'join',name);
    for (const html of [partyMemberActionsHTML(state,'채이레'),renderPresenceIntelPanel(state)]) {
      assert.doesNotMatch(partyButton(html,'채이레','join-only'),/disabled/);
      assert.match(partyButton(html,'채이레','join-pair'),/disabled/);
      assert.match(html,/2자리가 필요/);
    }
    const action=readPartyAction({dataset:{command:'join-only',name:'채이레'}});
    assert.ok(changeParty(state,action.action,action.name));
    assert.deepEqual(state.partyMembers,['한솔','예림','다온','채이레']);
    assert.ok(state.scenePeople.includes('위새봄'));
    assert.equal(partyButton(partyMemberActionsHTML(state,'위새봄'),'위새봄','join-pair'),'');
    assert.equal(partyButton(renderPresenceIntelPanel(state),'위새봄','join-pair'),'');
  }
});

test('동행 중에는 신뢰와 무관하게 새봄만 보낼 수 있고, 방문 중에는 이레의 신뢰를 따른다',()=>{
  for (const [trust,travelling] of [[60,true],[61,true],[61,false]]) {
    const state=pairAt(trust,travelling);
    const command=travelling ? 'leave-only' : 'dismiss';
    const label=travelling ? '위새봄만 보내기' : '새봄만 보내기';
    assert.match(partyControls(state),/이레와 둘만 남으려면/);
    assert.match(partyMemberActionsHTML(state,'위새봄'),new RegExp('data-command="'+command+'" data-name="위새봄"[^>]*>'+label));
    assert.match(renderPresenceIntelPanel(state),new RegExp('data-name="위새봄" data-command="'+command+'">'+label));
    state.pendingReply={};
    assert.match(partyMemberActionsHTML(state,'위새봄'),new RegExp('disabled>'+label));
    state.pendingReply=null;
    assert.ok(changeParty(state,command,'위새봄'));
    assert.deepEqual(partyRoster(state).present,['채이레']);
  }
  const visiting=pairAt(60);
  assert.match(partyMemberActionsHTML(visiting,'위새봄'),/두 사람과 헤어지기/);
  assert.match(partyMemberActionsHTML(visiting,'채이레'),/신뢰가 60을 넘으면 새봄을 먼저 보낼 수 있어/);
  assert.match(partyPickerHTML(visiting),/채이레 · 위새봄 동행/);
});

test('개별 동행 종료 확인에는 고른 사람만, 파티 해산 확인에는 전원이 표시된다',()=>{
  for (const trust of [60,61]) {
    const state=pairAt(trust,true);
    const confirm={dataset:{}}, prompt={}, cancel={focus(){}}, row={};
    const panel={querySelector:key=>key.includes('party-change') ? confirm : key.includes('prompt') ? prompt : cancel};
    const card={dataset:{presencePerson:'위새봄'},querySelector:key=>key.includes('confirmation') ? panel : row};
    setPresenceConfirmation(card,'leave-only',state);
    assert.equal(confirm.dataset.command,'leave-only');
    assert.equal(prompt.textContent,'위새봄만 먼저 보낼까요?');
    assert.equal(confirm.textContent,'위새봄만 보내기');
    setPresenceConfirmation(card,'disband',state);
    assert.match(prompt.textContent,/채이레 · 위새봄/);
    assert.equal(confirm.textContent,'파티 해산');
  }
});
