// 전직·각성 시험의 각오 고르기: 모델이 questUpdates를 빠뜨리거나 근거 문장을 조금 바꿔 옮겨도,
// 서술이 등반자의 답을 분명히 보여 주면 시험이 넘어간다(사과울 「서로 다른 보폭」 사례).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {jobQuestProgress, jobQuestSkill} from '../dist/game/job-quests.js';
import {jobQuestById} from '../dist/game/job-quest-data.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';

const QUEST = 'jq.summoner.4';

// 시연(1/2)을 마치고 각오 고르기(2/2) 차례인 사과울의 등반자.
function atChoice({demoThisTurn = false} = {}) {
  const s = createGame({name:'백영원', sheet:{level:'80', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  const quest = jobQuestById.get(QUEST);
  s.place = 'orchardfold';
  s.field.quests[QUEST] = 'active';
  s.log.push({id:crypto.randomUUID(), role:'system', place:'orchardfold', turn:s.turn, text:'수락', fieldAction:'accept', fieldId:QUEST});
  if (!demoThisTurn) s.turn++;
  const skill = jobQuestSkill(quest, quest.steps[0]);
  s.log.push({id:crypto.randomUUID(), role:'system', place:'orchardfold', turn:s.turn, text:'시연', jobSkill:skill.id, jobQuest:{id:QUEST, step:0}});
  if (!demoThisTurn) s.turn++;
  assert.equal(jobQuestProgress(s, quest).done, 1);
  return s;
}
const reply = (s, {declaration = '', gm, questUpdates = []}) =>
  applyQuestProgress(s, {id:crypto.randomUUID(), source:'ai', structured:true, turn:s.turn, declaration, gm, questUpdates});
const progress = s => jobQuestProgress(s, jobQuestById.get(QUEST));
const settled = s => s.log.findLast(line => line.jobQuest?.id === QUEST && line.jobQuest.step === 1);

test('모델이 questUpdates를 빠뜨려도 서술이 고른 답을 분명히 보여 주면 각오 고르기가 끝난다', () => {
  const s = atChoice();
  reply(s, {declaration:'지금까지 지켜 온 기준을 끝까지 붙들겠다고 답한다.',
    gm:'백영원은 지금까지 지켜 온 기준을 끝까지 붙들겠노라 답하며 대소환사로서의 맹세를 굳혔다. 하늘이 말없이 고개를 끄덕였다.'});
  assert.equal(settled(s)?.jobQuest.choice, 'steadfast');
  assert.equal(s.field.quests[QUEST], 'claimed');
});

test('근거 문장을 따옴표·띄어쓰기만 바꿔 옮겨도 받아 준다',() => {
  const s = atChoice();
  reply(s, {gm:'백영원은 현장의 변화에 맞춰 스스로 길을 새로 긋겠다고 답했다. 하늘이 미소를 지었다.',
    questUpdates:[{questId:QUEST, action:'step', step:'adapt', evidence:'“백영원은 현장의 변화에 맞춰  스스로 길을 새로 긋겠다고 답했다”'}]});
  assert.equal(settled(s)?.jobQuest.choice, 'adapt');
});

test('기술 시연을 마친 같은 턴에도 등반자가 답하면 각오 고르기로 넘어간다',() => {
  const s = atChoice({demoThisTurn:true});
  reply(s, {declaration:'기준을 끝까지 붙들겠다고 답한다.',
    gm:'백영원은 지금까지 지켜 온 기준을 끝까지 붙들겠다고 답했다.',
    questUpdates:[{questId:QUEST, action:'step', step:'steadfast', evidence:'백영원은 지금까지 지켜 온 기준을 끝까지 붙들겠다고 답했다.'}]});
  assert.equal(settled(s)?.jobQuest.choice, 'steadfast');
});

test('스승이 두 길을 함께 묻기만 하거나, 등반자 선언과 서술이 다른 답을 가리키면 넘기지 않는다',() => {
  const asked = atChoice();
  reply(asked, {gm:'하늘은 지금까지 지켜 온 기준을 끝까지 붙들지, 현장의 변화에 맞춰 스스로 길을 새로 그을지 고르라고 했다.'});
  assert.equal(progress(asked).done, 1);
  const split = atChoice();
  reply(split, {declaration:'현장의 변화에 맞춰 스스로 길을 새로 긋겠다고 답한다.',
    gm:'백영원은 지금까지 지켜 온 기준을 끝까지 붙들겠노라 답했다.'});
  assert.equal(progress(split).done, 1);
  const rejected = atChoice();
  reply(rejected, {gm:'백영원은 지금까지 지켜 온 기준을 끝까지 붙들겠다고 답했지만, 시험은 아직 끝나지 않았다.'});
  assert.equal(progress(rejected).done, 1);
});
