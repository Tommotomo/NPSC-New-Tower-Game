import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {canSeparateIre, changeParty, includeScenePeople, partyAdmission, partyRoster, travelPartner, withTravelPartners} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {fadeQuietVisitors, QUIET_TURNS} from '../dist/game/presence-fade.js';
import {departurePeople, localPeopleAtDeparture} from '../dist/game/travel-presence.js';

const ire='채이레', bom='위새봄', player='영채';
const pair=[ire,bom];
function setTrust(state,trust) {
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1)?.id ?? null,
    baselines:[{name:ire,trust},{name:bom,trust:100}]};
  assert.equal(characterAffinities(state).get(ire).trust,trust);
}
function load(state) {
  validateRecord(state);
  const restored=restoreRecord(structuredClone(state));
  validateRecord(restored);
  return restored;
}

for (const trust of [0,59,60,61,90]) test('only Ire trust above 60 unlocks independent admission and meetings ('+trust+')',()=>{
  const state=createGame({name:player});
  state.affinityCheckpoint={throughTurn:state.turn,scores:{[ire]:100}};
  setTrust(state,trust);
  const independent=trust>60;
  assert.equal(canSeparateIre(state),independent);
  assert.equal(travelPartner(ire,player,state),independent?null:bom);
  assert.equal(travelPartner(bom,player,state),independent?null:ire);
  assert.deepEqual(withTravelPartners([ire],player,state),independent?[ire]:pair);
  assert.deepEqual(withTravelPartners([ire],player),pair);
  assert.equal(Boolean(partyAdmission(['한솔','나리','다온'],ire,player,state).blocked),!independent);
  changeParty(state,'meet',ire);
  assert.deepEqual(partyRoster(load(state)).present,independent?[ire]:pair);
  changeParty(state,'join',ire);
  assert.deepEqual(load(state).partyMembers,independent?[ire]:pair);
  changeParty(state,'leave',ire);
  assert.deepEqual(load(state).partyMembers,[]);
  includeScenePeople(state,[bom]);
  assert.deepEqual(load(state).scenePeople,independent?[bom]:[bom,ire]);
});

test('explicit invitations can take either traveller alone or both together at any trust',()=>{
  for (const trust of [0,61]) for (const selected of pair) {
    const other=pair.find(name=>name!==selected);
    const state=createGame({name:player},{firstMeeting:selected});
    setTrust(state,trust);
    assert.deepEqual(state.scenePeople,[selected,other]);
    assert.ok(changeParty(state,'join-only',selected));
    let saved=load(state);
    assert.deepEqual(saved.partyMembers,[selected]);
    assert.deepEqual(saved.scenePeople,[other]);
    assert.ok(changeParty(saved,'join-only',other));
    assert.deepEqual(saved.partyMembers,[selected,other]);
    assert.ok(changeParty(saved,'leave-only',selected));
    assert.deepEqual(load(saved).partyMembers,[other]);

    const both=createGame({name:player},{firstMeeting:selected});
    setTrust(both,trust);
    assert.ok(changeParty(both,'join-pair',selected));
    assert.deepEqual(load(both).partyMembers,[selected,other]);
  }
});

test('with one free seat an explicit pair invitation is atomic and either singleton fits',()=>{
  for (const selected of pair) {
    const state=createGame({name:player},{firstMeeting:selected});
    for (const name of ['한솔','예림','다온']) changeParty(state,'join',name);
    const before=structuredClone(state);
    assert.throws(()=>changeParty(state,'join-pair',selected),/2자리가 필요/);
    assert.deepEqual(state,before);
    assert.ok(changeParty(state,'join-only',selected));
    assert.deepEqual(load(state).partyMembers,['한솔','예림','다온',selected]);
  }
});

test('ending a solo journey does not add the departing NPC back beside the other person on reload',()=>{
  const state=createGame({name:player},{firstMeeting:ire});
  assert.ok(changeParty(state,'join-only',ire));
  assert.ok(changeParty(state,'leave-only',ire));
  assert.deepEqual(load(state).scenePeople,[bom]);
});

test('passing the threshold leaves both travellers present until Saebom is asked to leave',()=>{
  for (const action of ['leave','dismiss']) {
    const state=createGame({name:player},{firstMeeting:ire,travelTogether:true});
    setTrust(state,61);
    assert.deepEqual(load(state).partyMembers,pair);
    assert.ok(changeParty(state,action,bom));
    assert.equal(state.log.at(-1).partyAction,'leave');
    assert.deepEqual(partyRoster(load(state)).present,[ire]);
    assert.ok(changeParty(state,'join',bom));
    assert.deepEqual(load(state).partyMembers,pair);
    assert.ok(changeParty(state,'leave',ire));
    assert.deepEqual(load(state).partyMembers,[bom]);
  }
});

test('an active Saebom visitor can be dismissed without losing the remaining conversation or reappearing on load',()=>{
  const state=createGame({name:player},{firstMeeting:bom});
  changeParty(state,'cooperate',bom);
  setTrust(state,61);
  assert.deepEqual(state.scenePeople,[bom,ire]);
  assert.ok(changeParty(state,'dismiss',bom));
  assert.equal(state.encounter,ire);
  assert.deepEqual(state.collaborators,[]);
  assert.deepEqual(load(state).scenePeople,[ire]);
  advanceScene(state,{kind:'act',text:'속이야기 들려줘.',expectedTurn:state.turn},true);
  const id=state.pendingReply.id;
  const saved=load(state);
  assert.deepEqual(saved.pendingReply.scene.scenePeople,[ire]);
  const packet=JSON.parse(buildSceneRequest(saved,id).prompt);
  assert.equal(packet.privateTalk?.speaker,ire);
  assert.equal(packet.privateTalk.stories.length,1);
  finishScene(saved,id);
  assert.ok(saved.log.some(line=>line.topic==='party.private' && line.speaker===ire));
  assert.deepEqual(partyRoster(load(saved)).present,[ire]);
});

test('low trust still requires the pair after a pending save is restored',()=>{
  const state=createGame({name:player},{firstMeeting:ire,travelTogether:true});
  setTrust(state,60);
  advanceScene(state,{kind:'act',text:'속이야기 들려줘.',expectedTurn:state.turn},true);
  const saved=load(state);
  assert.deepEqual(saved.pendingReply.scene.partyMembers,pair);
  assert.equal(JSON.parse(buildSceneRequest(saved,saved.pendingReply.id).prompt).privateTalk,undefined);
  finishScene(saved,saved.pendingReply.id);
  assert.ok(changeParty(saved,'leave',bom));
  assert.deepEqual(partyRoster(load(saved)).present,[]);
});

test('a new trust drop cannot invalidate an existing solo journey and applies to the next trip',()=>{
  const state=createGame({name:player},{firstMeeting:ire,travelTogether:true});
  setTrust(state,61);
  changeParty(state,'leave',bom);
  setTrust(state,58);
  assert.equal(canSeparateIre(state),false);
  const saved=load(state);
  assert.deepEqual(saved.partyMembers,[ire]);
  changeParty(saved,'leave',ire);
  changeParty(saved,'join',ire);
  assert.deepEqual(load(saved).partyMembers,pair);
});

test('a legacy save uses actual affinity until trust is migrated',()=>{
  const state=createGame({name:player},{firstMeeting:ire,travelTogether:true});
  delete state.career.relationshipTrust;
  state.affinityCheckpoint={throughTurn:state.turn,scores:{[ire]:60}};
  assert.equal(canSeparateIre(state),false);
  state.affinityCheckpoint.scores[ire]=61;
  assert.equal(canSeparateIre(state),true);
  changeParty(state,'leave',bom);
  assert.deepEqual(load(state).partyMembers,[ire]);
});

test('once separable, a silent visitor may depart while Ire keeps speaking',()=>{
  for (const trust of [60,61]) {
    const state=createGame({name:player},{firstMeeting:ire});
    setTrust(state,trust);
    const line={id:crypto.randomUUID(),role:'player',turn:state.turn+=QUIET_TURNS,place:state.place,sceneAction:'act',text:'이레에게 인사한다.'};
    state.log.push(line);
    assert.deepEqual(fadeQuietVisitors(state,{player:line,speakers:[ire]}),trust>60?[bom]:[]);
    assert.deepEqual(partyRoster(state).present,trust>60?[ire]:pair);
  }
});

test('Ire can travel without silently bringing a visitor left at the previous place',()=>{
  const state=createGame({name:player},{firstMeeting:ire});
  setTrust(state,61);
  changeParty(state,'join',ire);
  assert.deepEqual(state.partyMembers,[ire]);
  assert.deepEqual(localPeopleAtDeparture(state),[bom]);
  state.place='sailport';
  state.scenePeople=[];
  state.log.push({id:crypto.randomUUID(),role:'player',sceneAction:'move',turn:++state.turn,place:state.place,text:'돛나루로 이동'},
    {id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'종문성 → 돛나루',departurePeople:[bom]});
  assert.deepEqual(departurePeople(state),[bom]);
});
