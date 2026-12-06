// 장면 인물 목록에 「하나」「둘」「시선<」 같은 낱말이 엑스트라로 들어오지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {includeScenePeople,partyRoster,plausiblePersonName} from '../dist/game/party.js';
import {applyPartyEvents} from '../dist/game/party-events.js';

const chance = {mode:'chance',candidates:[{name:'사현서'}],allowLocal:true};
function turn(state,text,gm,events) {
  const player={id:crypto.randomUUID(),role:'player',turn:++state.turn,place:state.place,sceneAction:'act',text};
  state.log.push(player,{id:crypto.randomUUID(),role:'gm',turn:state.turn,place:state.place,text:gm});
  return applyPartyEvents(state,{player,gm,partyEvents:events,casting:chance});
}

test('수 세는 말·감각 낱말·기호 섞인 이름은 인물이 아니다',() => {
  for (const word of ['하나','둘','셋','하나둘','시선','시선<','눈길','발소리','<시선>','둘>','시선들','차가운 시선','누군가의 시선','낯선 발소리','짐꾼 둘']) assert.equal(plausiblePersonName(word), false, word);
  for (const name of ['사현서','하늘','수린','보리 영감','티스푼 경','Mira']) assert.equal(plausiblePersonName(name), true, name);
});

test('모델이 partyEvents로 「하나」「둘」「시선<」을 만나게 해도 장면 인물에 넣지 않는다',() => {
  const s=createGame({name:'단비'});
  const gm='짐꾼 하나가 고개를 들었다. 둘이 동시에 웃었다. 시선이 단비에게 꽂혔다. 사현서가 다가와 인사를 건넸다.';
  const result=turn(s,'주위를 둘러본다.',gm,[
    {action:'meet',person:'하나',evidence:'짐꾼 하나가 고개를 들었다.'},
    {action:'meet',person:'둘',evidence:'둘이 동시에 웃었다.'},
    {action:'meet',person:'시선<',evidence:'시선이 단비에게 꽂혔다.'},
    {action:'meet',person:'수린',evidence:'사현서가 다가와 인사를 건넸다.'}]);
  assert.deepEqual(result.map(e=>e.person),['사현서']);
  assert.deepEqual(partyRoster(s).present,['사현서']);
});

test('서술에서 장면 인물을 더할 때도 낱말은 걸러 낸다',() => {
  const s=createGame({name:'단비'});
  includeScenePeople(s,['하나','둘','시선<','짐꾼 수린','사현서']);
  assert.deepEqual(s.scenePeople.filter(name=>name!==s.companion?.name && !(s.partyMembers||[]).includes(name)),['사현서']);
});
