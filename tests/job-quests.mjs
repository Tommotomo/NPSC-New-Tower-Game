import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {getJobView, useJobSkill} from '../dist/game/job-system.js';
import {advanceJob, playJobQuest} from './helpers/job-trials.mjs';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {placeById} from '../dist/game/data.js';
import {JOB_MENTORS, JOB_QUESTS, jobKeepsakeItems} from '../dist/game/job-quest-data.js';
import {jobPlaceName, jobQuestLocalChoices, jobQuestSkill, jobRecordShelf, jobStepPlace, jobStoryShelf, mentorSuggestedBranch} from '../dist/game/job-quests.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {jobRecordSection} from '../dist/ui/job-record.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};
const questOf = (s, id) => fieldView(s).quests.find(q => q.id === id);
const scene = (s, command) => advanceScene(s, {...command, expectedTurn:s.turn}, false);
const go = (s, place) => { if (s.place !== place) moveTo(s, place); };

// Lv.100 등반자. 직업은 아직 없고, 지도 이동이 막히지 않게 RP 집중 모드로 둔다.
function climber() {
  const s = createGame({name:'시험자', sheet:{level:'100', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  s.ui = {...s.ui, rpFocus:true};
  return s;
}

test('원고: 기본 직업 14×2편과 갈래 30×3편(입문·전문직·1차·2차·최종 각성), 장소와 기술과 갈래가 실제 데이터와 맞는다', () => {
  const parts = JOB_QUESTS.reduce((count, q) => ({...count, [q.part]:(count[q.part] || 0)+1}), {});
  assert.deepEqual(parts, {1:14, 2:14, 3:30, 4:30, 5:30});
  assert.equal(new Set(JOB_QUESTS.map(q => q.id)).size, 118);
  for (const job of JOB_CATALOG) {
    assert.ok(JOB_MENTORS[job.id], job.id+' 스승');
    for (const part of [1, 2]) {
      const quest = JOB_QUESTS.find(q => q.id === 'jq.'+job.id+'.'+part);
      assert.ok(quest, job.id+' '+part+'편');
      assert.equal(quest.job, job.id);
    }
    assert.ok(JOB_QUESTS.find(q => q.id === 'jq.'+job.id+'.1').steps.some(step => step.skill === 'base'), job.id+' 1편은 수습 시연을 한다');
    const choose = JOB_QUESTS.find(q => q.id === 'jq.'+job.id+'.2').steps.at(-1);
    assert.ok(choose.choose, job.id+' 2편 마지막은 방식 고르기');
    assert.deepEqual(choose.options.map(o => o.branch).sort(), job.branches.map(b => b.id).sort());
    for (const branch of job.branches) {
      for (const [part, skill] of [[3, 'branch'], [4, 'awaken1'], [5, 'awaken2']]) {
        const quest = JOB_QUESTS.find(q => q.id === 'jq.'+branch.id+'.'+part);
        assert.ok(quest, branch.id+' '+part+'편');
        assert.equal(quest.job, job.id);
        assert.equal(quest.branch, branch.id);
        assert.ok(quest.steps.some(step => step.skill === skill), branch.id+' '+part+'편은 '+skill+' 기술을 쓴다');
      }
    }
  }
  for (const quest of JOB_QUESTS) {
    for (const step of quest.steps) {
      if (step.place !== 'mago') assert.ok(placeById[step.place], quest.id+' · '+step.place);
      if (step.fallback) assert.ok(placeById[step.fallback], quest.id+' · '+step.fallback);
      if (step.skill) assert.ok(jobQuestSkill(quest, step), quest.id+' 기술');
      assert.ok(step.skill || step.action || step.choose || step.choices, quest.id+' 단계 종류');
      if (step.choices) assert.equal(step, quest.steps.at(-1));
      // 38층 요양소 시험은 38층에 아직 못 간 등반자를 위해 바깥 거점을 둔다.
      if (step.place === 'tower38') assert.ok(step.fallback, quest.id+' 38층 대체 거점');
    }
  }
  // 1·2·3편 44개와 5편 최종 각성 증표 30개.
  assert.equal(jobKeepsakeItems.length, 74);
  assert.ok(jobKeepsakeItems.every(item => item.bound && item.category === '기념품'));
});

test('정찰병 1편은 수락만 의뢰 창에서 하고, 장면 행동과 입문 시연으로 끝내면 그 자리에서 정찰병이 된다', () => {
  const s = climber();
  // 임무 창에는 1편 열네 개를 한꺼번에 띄우지 않는다. 스승이 있는 곳에서만 보인다.
  assert.equal(questOf(s, 'jq.scout.1'), undefined);
  go(s, 'redforge'); go(s, 'sailport');
  assert.equal(questOf(s, 'jq.scout.1').status, 'offered');
  op(s, {type:'accept', id:'jq.scout.1'});
  let view = questOf(s, 'jq.scout.1');
  assert.equal(view.action, null, '수락한 뒤에는 의뢰 창 진행 버튼이 없다');
  assert.match(view.rpHint, /차무연과\(와\) 직접 롤플레이/);
  assert.throws(() => op(s, {type:'job-step', id:'jq.scout.1'}), /롤플레이 장면/);
  // 비AI 기본 서술: 장면 선택지 문장을 선언하면 원고 지문으로 한 단계가 넘어간다.
  const [row] = jobQuestLocalChoices(s);
  assert.equal(row.label, '승강로 난간에서 상승풍 짚기');
  const minutes = s.clock.elapsedMinutes;
  scene(s, {kind:'act', text:row.label});
  assert.equal(s.clock.elapsedMinutes, minutes+15);
  assert.deepEqual(s.log.at(-1).jobQuest, {id:'jq.scout.1', step:0});
  view = questOf(s, 'jq.scout.1');
  assert.equal(view.completedSteps, 1);
  assert.match(view.skillHint, /입문 시연 · 바람에 매단 향표/);
  // 수습 시연 카드는 시험 장소에서만 쓸 수 있다.
  go(s, 'floodgarden');
  assert.equal(getJobView(s).trialSkill.canUse, false);
  assert.match(getJobView(s).trialSkill.reason, /돛나루에서 시연/);
  assert.equal(useJobSkill(s, 'scout-15').ok, false);
  go(s, 'sailport');
  const trial = useJobSkill(s, 'scout-15');
  assert.equal(trial.ok, true, trial.reason);
  assert.match(trial.sceneCommand.discovery, /^job-skill-trial:jq\.scout\.1:1:scout-15:standard$/);
  scene(s, trial.sceneCommand);
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 2);
  assert.equal(s.career.readyAt['scout-15'], undefined, '수습 시연은 영구 기술 기록을 남기지 않는다');
  const xp = earnedXp(s), coins = s.field.coins;
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  const receipt = s.log.findLast(line => line.jobQuest?.settled);
  assert.match(receipt.text, /무연의 향표 매듭끈 ×1/);
  assert.match(receipt.text, /차무연 호감도 \+3/);
  assert.match(receipt.text, /전직 확정 · 정찰병/);
  assert.deepEqual(receipt.questAffinity, {person:'차무연', points:3});
  assert.equal(receipt.jobQuest.promoted.jobId, 'scout');
  assert.equal(earnedXp(s)-xp, 200, '의뢰 100 XP + 1편 몫 100 XP');
  assert.equal(s.field.coins-coins, 10);
  assert.equal(s.items['item.job.scout.1'], 1);
  assert.equal(s.career.jobId, 'scout');
  assert.equal(getJobView(s).jobStage, 1);
  assert.equal(getJobView(s).trialSkill, null);
  const reloaded = reload(s);
  assert.equal(questOf(reloaded, 'jq.scout.1').status, 'claimed');
  // 2편은 Lv.25에 열린다(시험자는 Lv.100).
  assert.equal(questOf(reloaded, 'jq.scout.2').status, 'offered');
});

test('기념품은 팔거나 선물할 수 없고, 모델 판정으로는 기술 시연 단계를 건너뛸 수 없다', async () => {
  const s = await playJobQuest(climber(), 'jq.scout.1');
  const bagItem = fieldView(s).bag.find(item => item.id === 'item.job.scout.1');
  assert.ok(bagItem);
  const offer = fieldView(s).sellOffers.find(item => item.id === 'item.job.scout.1');
  assert.equal(offer.sellableQuantity, 0);
  const {giftBonusForItem} = await import('../dist/game/field-crafting.js');
  assert.equal(giftBonusForItem(bagItem), 0);
  const {applyQuestProgress} = await import('../dist/game/quest-progress.js');
  // 1편 기술 단계에서 모델이 "시연했다·완료했다"를 말해도 넘어가지 않는다. 기술은 직업 수첩으로만 쓴다.
  const t = climber();
  go(t, 'redforge'); go(t, 'sailport');
  op(t, {type:'accept', id:'jq.scout.1'});
  scene(t, {kind:'act', text:jobQuestLocalChoices(t)[0].label});
  const before = questOf(t, 'jq.scout.1').completedSteps;
  const gm = '난간 끝에 향표를 매달아 바람 길을 표시했다. 무연이 시험을 마쳤다고 고개를 끄덕였다.';
  applyQuestProgress(t, {id:'scene-test', source:'ai', structured:true, gm, turn:t.turn,
    questUpdates:[{questId:'jq.scout.1', action:'step', evidence:'난간 끝에 향표를 매달아 바람 길을 표시했다.'},
      {questId:'jq.scout.1', action:'complete', evidence:'무연이 시험을 마쳤다고 고개를 끄덕였다.'}]});
  assert.equal(questOf(t, 'jq.scout.1').status, 'active');
  assert.equal(questOf(t, 'jq.scout.1').completedSteps, before);
  assert.equal(t.career.jobId ?? null, null);
});

test('2편에서 고른 방식은 전직 화면에 "스승이 본 길"로만 남는다', async () => {
  const s = climber();
  await playJobQuest(s, 'jq.swordsman.1');
  await playJobQuest(s, 'jq.swordsman.2', 'duelist');
  assert.equal(mentorSuggestedBranch(s).branchId, 'duelist');
  const html = renderJobNotebook(s, getJobView(s));
  assert.match(html, /스승이 본 길/);
  assert.match(html, /스승의 시험 · 사현서/);
  // 2편은 전문직 자격을 연다. 다른 갈래로 전직해도 되고, 그 갈래의 3편이 열린다.
  assert.equal(getJobView(s).canAdvance, true, getJobView(s).reason);
  const next = advanceJob(s, 'spellblade');
  assert.equal(next.ok, true);
  assert.equal(questOf(next.state, 'jq.spellblade.3').status, 'offered');
  assert.equal(questOf(next.state, 'jq.duelist.3'), undefined);
  assert.deepEqual(jobStoryShelf(next.state).rows.map(row => row.part), [1, 2, 3, 4, 5]);
});

test('업데이트 전에 이미 전직한 등반자에게는 2편에서 자기 갈래의 방식이 맨 위에 "이미 걷는 길"로 뜬다', () => {
  let s = climber();
  s = advanceJob(s, 'fighter').state;
  s = advanceJob(s, 'destroyer').state;
  // 예전 판에서 시험 없이 전직한 기록. 단계는 그대로 두고, 지나간 2편도 다시 받을 수 있다.
  const xp = earnedXp(s);
  delete s.field.quests['jq.fighter.1'];
  delete s.field.quests['jq.fighter.2'];
  s.career.bonusXp += xp-earnedXp(s); // 그때 받은 XP는 다른 영수증으로 남아 있었다.
  assert.equal(getJobView(s).jobStage, 2);
  go(s, 'bellgate'); go(s, 'fourways');
  op(s, {type:'accept', id:'jq.fighter.2'});
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  scene(s, {kind:'act', text:jobQuestLocalChoices(s)[0].label});
  const options = questOf(s, 'jq.fighter.2').options;
  assert.equal(options[0].role, 'destroyer');
  assert.match(options[0].branch, /이미 걷는 길/);
  assert.doesNotMatch(options[1].branch, /이미 걷는 길/);
});

test('38층에 가 보지 않았으면 사제 2편과 요양소 3편은 바깥 거점에서 진행한다', () => {
  const s = climber();
  const at = id => {
    const quest = JOB_QUESTS.find(q => q.id === id);
    return quest.issuer+' · '+jobPlaceName(jobStepPlace(s, quest.steps[0]));
  };
  assert.match(at('jq.priest.2'), /해원결 · 돛나루/);
  assert.match(at('jq.healer.3'), /해원결 · 돛나루/);
  assert.match(at('jq.chronomancer.3'), /해원결 · 돛나루/);
  assert.match(at('jq.darkknight.3'), /권파도 · 종문성/);
  s.tower.highestFloor = 38;
  assert.match(at('jq.healer.3'), /38층/);
});

test('118편 모두 의뢰 창 진행 버튼 없이 장면과 수첩 시연만으로 끝까지 진행해 최종 각성까지 오른다', async () => {
  for (const job of JOB_CATALOG) for (const branch of job.branches) {
    const s = climber();
    await playJobQuest(s, 'jq.'+job.id+'.1');
    assert.equal(s.career.jobId, job.id, job.id+' 1편으로 전직');
    await playJobQuest(s, 'jq.'+job.id+'.2', branch.id);
    const result = advanceJob(s, branch.id);
    assert.equal(result.ok, true, result.reason);
    Object.assign(s, result.state);
    for (const part of [3, 4, 5]) {
      if (part === 5) s.tower.gate100Opened = true;
      await playJobQuest(s, 'jq.'+branch.id+'.'+part);
      assert.equal(getJobView(s).jobStage, part, branch.id+' '+part+'편으로 각성');
    }
    assert.equal(s.items['item.job.'+branch.id+'.3'], 1);
    assert.equal(s.items['item.job.'+branch.id+'.5'], 1);
    validateRecord(reload(s));
  }
});

test('등반자 정보의 직업 기록 진열장은 받을 기념품 칸을 두고 받은 것만 채운다', async () => {
  let s = climber();
  await playJobQuest(s, 'jq.archer.1');
  await playJobQuest(s, 'jq.archer.2', 'sniper');
  s = advanceJob(s, 'sniper').state;
  const shelf = jobRecordShelf(s);
  assert.deepEqual(shelf.slots.map(slot => [slot.id, slot.owned]), [['item.job.archer.1', true], ['item.job.sniper.3', false]]);
  assert.equal(shelf.mentor, '윤가람');
  const html = jobRecordSection(s);
  assert.match(html, /망루의 분필 한 토막/);
  assert.match(html, /기념품 1 \/ 2/);
  assert.match(html, /아직 비어 있음/);
  // 윤가람은 도시록 인물이 되어 궁수 이야기의 호감도를 받는다.
  assert.ok(s.log.some(line => line.questAffinity?.person === '윤가람'));
});
