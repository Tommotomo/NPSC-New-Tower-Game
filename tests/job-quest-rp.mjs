// 전직·각성 시험 롤플레이 통합(JOB-QUEST-RP-PLAN §8.2 검증 기준).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceJob as gatedAdvanceJob, getJobView, learnJob as gatedLearnJob, useJobSkill} from '../dist/game/job-system.js';
import {advanceJob, playJobQuest} from './helpers/job-trials.mjs';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {
  activeJobQuestActorsHere, jobQuestLocalChoices, jobQuestsPrompt, jobQuestUnlock, matchJobQuestChoice, offeredJobQuestActorsHere,
} from '../dist/game/job-quests.js';
import {jobQuestById} from '../dist/game/job-quest-data.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => performFieldAction(s, {...params, expectedRevision:s.field.revision});
const questOf = (s, id) => fieldView(s).quests.find(q => q.id === id);
const scene = (s, command, waiting = false) => advanceScene(s, {...command, expectedTurn:s.turn}, waiting);
const go = (s, place) => { if (s.place !== place) moveTo(s, place); };
const renewal = run => {
  globalThis.document = {documentElement:{dataset:{visualTheme:'d3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

function climber(level = 100) {
  const s = createGame({name:'시험자', sheet:{level:String(level), resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  s.ui = {...s.ui, rpFocus:true};
  return s;
}
// 모델 답변 하나를 확정한다(구조화 응답의 questUpdates만 본다).
function modelReply(s, {declaration = '', gm, questUpdates}) {
  return applyQuestProgress(s, {id:crypto.randomUUID(), source:'ai', structured:true, turn:s.turn, declaration, gm, questUpdates});
}

test('수락한 뒤에는 임무 창 어디에도 단계 진행 버튼이 없고, 직행 명령도 막힌다', () => {
  const s = climber();
  go(s, 'redforge'); go(s, 'sailport');
  op(s, {type:'accept', id:'jq.scout.1'});
  const pages = [
    renewal(() => renderClimberBook(s, 'quest')),
    fieldKitPanel(s, 'quests'),
    renderStatusNotebook(s, 'quest'),
  ];
  for (const html of pages) {
    assert.doesNotMatch(html, /data-command="job-step"/);
    assert.doesNotMatch(html, /kit-job-option/);
    assert.match(html, /data-act="focus-job-rp"/, '장면으로 돌아가는 안내가 있다');
  }
  assert.throws(() => op(s, {type:'job-step', id:'jq.scout.1'}), /롤플레이 장면/);
  // 기술 단계에서는 수첩으로 보낸다.
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  assert.match(renewal(() => renderClimberBook(s, 'quest')), /data-act="open-job-tab"/);
  assert.match(fieldKitPanel(s, 'quests'), /직업 수첩 열기/);
});

test('시험을 마치지 않으면 전직·각성·새 직업이 잠기고, 수첩은 시험 안내와 수락 버튼을 보여 준다', async () => {
  const s = climber();
  const first = gatedAdvanceJob(s, 'scout');
  assert.equal(first.ok, false);
  assert.match(first.reason, /입문 시험 필요 · 차무연의 「바람이 먼저 고르는 길」/);
  await playJobQuest(s, 'jq.scout.1');
  assert.equal(getJobView(s).jobStage, 1, '1편을 마친 그 장면에서 기본직이 확정된다');
  let view = getJobView(s);
  assert.equal(view.canAdvance, false);
  assert.match(view.reason, /전문직 전직 시험 필요 · 차무연의 「/);
  assert.match(renderJobNotebook(s, view), /data-command="accept" data-id="jq\.scout\.2"/);
  await playJobQuest(s, 'jq.scout.2', 'tracker');
  view = getJobView(s);
  assert.equal(view.canAdvance, true, view.reason);
  // 2편은 자격만 연다. 갈래는 등반자가 고른다.
  Object.assign(s, gatedAdvanceJob(s, 'standard-bearer').state);
  assert.equal(s.career.branchId, 'standard-bearer');
  view = getJobView(s);
  assert.match(view.reason, /1차 각성 시험 필요/);
  assert.equal(gatedAdvanceJob(s, view.options[0].id).ok, false);
  await playJobQuest(s, 'jq.standard-bearer.3');
  assert.equal(getJobView(s).jobStage, 3, '조건이 찼으면 3편 완결 장면에서 바로 각성한다');
  // 둘째 직업도 그 스승의 1편부터.
  const learn = gatedLearnJob(s, 'priest');
  assert.equal(learn.ok, false);
  assert.match(learn.reason, /입문 시험 필요 · 천태율/);
  validateRecord(reload(s));
});

test('수습 시연은 1편의 기술 단계에서 그 장소에서만 열리고, 시험을 중단하면 곧바로 거둔다', () => {
  const s = climber();
  go(s, 'redforge'); go(s, 'sailport');
  op(s, {type:'accept', id:'jq.priest.1'});
  assert.equal(getJobView(s).trialSkill, null, '첫 단계(호흡 세기) 동안에는 수습 기술이 없다');
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  const trial = getJobView(s).trialSkill;
  assert.equal(trial.skillId, 'priest-15');
  assert.equal(trial.kind, '입문 시연');
  // 체력이 가득해도 환자 치료 시연으로 쓸 수 있다.
  s.player.sheet.resources.hp = s.player.sheet.resources.maxHp;
  assert.equal(getJobView(s).trialSkill.canUse, true, getJobView(s).trialSkill.reason);
  go(s, 'redforge');
  assert.equal(getJobView(s).trialSkill.canUse, false);
  assert.equal(useJobSkill(s, 'priest-15').ok, false);
  go(s, 'sailport');
  op(s, {type:'cancel', id:'jq.priest.1'});
  assert.equal(getJobView(s).trialSkill, null);
  assert.equal(useJobSkill(s, 'priest-15').ok, false);
  // 입문 시험은 동시에 하나만. 중단했으니 다른 직업 1편을 바로 받을 수 있다.
  assert.equal(jobQuestUnlock(s, jobQuestById.get('jq.scout.1')).open, true);
  op(s, {type:'accept', id:'jq.scout.1'});
  assert.equal(jobQuestUnlock(s, jobQuestById.get('jq.priest.1')).open, false);
});

test('AI 모드: 스승에게 말을 걸어 수락하고, 자유 서술로 단계·갈림길을 밟고, 기술만 수첩으로 시연해 전직까지 마친다', () => {
  const s = climber();
  go(s, 'redforge'); go(s, 'sailport');
  // 말로 수락. 플레이어가 청하고, 서술에 근거 문장이 있어야 한다.
  modelReply(s, {declaration:'무연에게 바람 읽는 법을 가르쳐 달라고 청한다.',
    gm:'차무연이 고개를 끄덕였다. 하역장 갈림길 하나를 같이 읽어 보자고 했다.',
    questUpdates:[{questId:'jq.scout.1', action:'accept', evidence:'하역장 갈림길 하나를 같이 읽어 보자고 했다.'}]});
  assert.equal(s.field.quests['jq.scout.1'], 'active');
  // 근거 없는 진행과 질문은 넘어가지 않는다.
  modelReply(s, {gm:'무연이 난간을 가리켰다.', questUpdates:[{questId:'jq.scout.1', action:'step', evidence:'상승풍을 짚었다.'}]});
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 0);
  s.turn++;
  modelReply(s, {declaration:'난간에 손바닥을 대고 바람을 기다린다.',
    gm:'난간에 손바닥을 대자 돛보다 먼저 손등을 스치는 바람이 느껴졌다. 그 방향이 오늘의 길이었다.',
    questUpdates:[{questId:'jq.scout.1', action:'step', evidence:'난간에 손바닥을 대자 돛보다 먼저 손등을 스치는 바람이 느껴졌다.'},
      {questId:'jq.scout.1', action:'complete', evidence:'그 방향이 오늘의 길이었다.'}]});
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 1, '한 턴에 한 단계만');
  assert.deepEqual(s.log.at(-1).jobQuest, {id:'jq.scout.1', step:0});
  // 기술 단계: 모델은 준비까지만, 시연은 수첩 → 장면 턴.
  const used = useJobSkill(s, 'scout-15');
  assert.ok(used.sceneCommand);
  scene(s, used.sceneCommand, true);
  const pending = s.pendingReply.id;
  const request = buildSceneRequest(s, pending);
  const sceneJson = JSON.parse(request.prompt);
  assert.ok(sceneJson.thisTurn.confirmedEvents.some(event => event.jobQuest?.id === 'jq.scout.1'));
  assert.match(request.system, /confirmedEvents에 jobQuest·jobSkill이 있으면/);
  finishScene(s, pending);
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 2);
  s.turn++;
  const xp = earnedXp(s);
  modelReply(s, {declaration:'찾은 길을 무연에게 알린다.',
    gm:'찾은 길을 알리자 무연이 향표 매듭을 한 번 풀었다가 다시 묶어 주었다.',
    questUpdates:[{questId:'jq.scout.1', action:'step', evidence:'찾은 길을 알리자 무연이 향표 매듭을 한 번 풀었다가 다시 묶어 주었다.'}]});
  assert.equal(s.field.quests['jq.scout.1'], 'claimed');
  assert.equal(s.career.jobId, 'scout');
  assert.equal(s.items['item.job.scout.1'], 1);
  assert.equal(earnedXp(s)-xp, 200);
  const receipt = s.log.findLast(line => line.jobQuest?.settled);
  assert.equal(receipt.jobStage, 1);
  assert.equal(receipt.source, 'ai');
  validateRecord(reload(s));
});

test('AI 모드의 갈림길: 갈래 이름이나 바꿔 쓴 문장도 정확히 한 방식으로 읽고, 모호하면 넘기지 않는다', () => {
  const quest = jobQuestById.get('jq.fighter.2');
  const step = quest.steps.at(-1);
  assert.equal(matchJobQuestChoice(quest, step, 'destroyer').key, 'destroyer');
  assert.equal(matchJobQuestChoice(quest, step, '디스트로이어').key, 'destroyer');
  assert.equal(matchJobQuestChoice(quest, step, '이번엔 디스트로이어처럼 부술 곳을 골라 친다').key, 'destroyer');
  assert.equal(matchJobQuestChoice(quest, step, '마물의 무게를 받아 흘려 던진다').key, 'grappler');
  assert.equal(matchJobQuestChoice(quest, step, '그냥 지켜본다'), null);
});

test('스승은 시험 장소에 나온다: 38층에 못 간 등반자에게는 해원결이 돛나루, 권파도가 종문성에서 기다린다', () => {
  for (const [job, branch, mentor, place] of [['priest', 'chronomancer', '해원결', 'sailport'], ['knight', 'darkknight', '권파도', 'bellgate']]) {
    let s = climber();
    s = advanceJob(s, job).state;
    s = advanceJob(s, branch).state;
    s.ui = {...s.ui, rpFocus:false};
    op(s, {type:'accept', id:'jq.'+branch+'.3'});
    go(s, place === 'sailport' ? 'redforge' : 'bellgate'); go(s, place);
    assert.deepEqual(activeJobQuestActorsHere(s).map(actor => actor.name), [mentor], branch);
    assert.equal(canAppearHere(s, mentor), true);
    const prompt = jobQuestsPrompt(s, {present:[mentor]});
    assert.equal(prompt.jobQuests[0].here, true);
    assert.equal(prompt.jobQuests[0].issuer, mentor);
  }
  // 아직 맡지 않은 시험의 스승은 이름이나 시험 이야기를 꺼낼 때 찾아온다.
  const s = climber();
  go(s, 'redforge'); go(s, 'sailport');
  assert.deepEqual(offeredJobQuestActorsHere(s, {words:'차무연에게 입문 시험을 청한다'}).map(actor => actor.name).includes('차무연'), true);
  assert.equal(jobQuestsPrompt(s, {words:'정찰병이 되고 싶다고 말한다'}).jobQuestOffers?.[0]?.id, 'jq.scout.1');
});

test('완결 턴을 되돌리면 단계·기념품·동화·호감도·직업까지 한꺼번에 돌아온다', () => {
  const s = climber();
  go(s, 'redforge'); go(s, 'sailport');
  op(s, {type:'accept', id:'jq.scout.1'});
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  scene(s, useJobSkill(s, 'scout-15').sceneCommand);
  const before = reload(s);
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  assert.equal(s.career.jobId, 'scout');
  rewindToBeforeTurn(s, turnRewindTarget(s, s.turn));
  for (const key of ['career', 'items', 'turn']) assert.deepEqual(s[key], before[key], key);
  assert.equal(s.field.coins, before.field.coins);
  assert.deepEqual(s.field.quests, before.field.quests);
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 2);
  assert.equal(getJobView(s).trialSkill?.skillId, undefined, '마지막 단계(보고)를 앞둔 상태로 돌아간다');
  validateRecord(reload(s));
});

test('업데이트 전에 이미 각성한 세이브는 그대로 열리고, 앞 편을 건너뛰었어도 다음 시련을 바로 받는다', () => {
  let s = climber();
  for (const id of ['swordsman', 'duelist', 'duelist-50']) s = advanceJob(s, id).state;
  // 예전 판에는 시험이 없었다: 시험 완료 표시만 지우고 그때 받은 XP는 그대로 둔다.
  const xp = earnedXp(s);
  for (const id of ['jq.swordsman.1', 'jq.swordsman.2', 'jq.duelist.3']) delete s.field.quests[id];
  s.career.bonusXp += xp-earnedXp(s);
  const old = reload(s);
  assert.equal(getJobView(old).jobStage, 3, '강등하지 않는다');
  assert.equal(questOf(old, 'jq.duelist.4').status, 'offered', '3편 없이도 4편이 열린다');
  assert.equal(questOf(old, 'jq.swordsman.2').status, 'offered', '지나간 편도 다시 체험할 수 있다');
  assert.match(getJobView(old).reason, /2차 각성 시련 필요 · 사현서/);
});

test('장면 요청: 활성 시험·전직 직후 반응·스승과의 지난 시험이 들어가고, 일반 의뢰 목록에는 중복으로 싣지 않는다', async () => {
  const s = climber();
  await playJobQuest(s, 'jq.scout.1');
  // 전직 직후 첫 장면에는 전직 사실이 한 번 실린다.
  const recent = jobQuestsPrompt(s, {present:['차무연']});
  assert.equal(recent.recentCareerEvent.kind, 'base');
  assert.equal(recent.recentCareerEvent.mentor, '차무연');
  assert.match(recent.mentorHistory[0], /차무연 · 「바람이 먼저 고르는 길」\(기본직 입문 시험\) 완료/);
  op(s, {type:'accept', id:'jq.scout.2'});
  scene(s, {kind:'act', text:'무연과 하역장 쪽을 함께 살핀다.'}, true);
  const request = buildSceneRequest(s, s.pendingReply.id);
  const sceneJson = JSON.parse(request.prompt);
  assert.equal(sceneJson.jobQuests[0].id, 'jq.scout.2');
  assert.equal(sceneJson.jobQuests[0].currentStep.kind, 'action');
  assert.ok(!JSON.stringify(sceneJson.fieldKit || {}).includes('jq.scout.2'), '전용 칸에만 싣는다');
  assert.match(request.system, /jobQuests는 등반자가 진행 중인 전직·각성 시험/);
  assert.ok(request.system.length+request.prompt.length < 40000);
});
