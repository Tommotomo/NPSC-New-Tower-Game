// 전직·각성은 스승의 롤플레이 시험(jq.*)을 마쳐야 열린다(JOB-QUEST-RP-PLAN).
// 전투·장비·시간 규칙처럼 시험 자체와 무관한 테스트는 이번 전직에 필요한 시험 하나만 마친 것으로 두고 전직한다.
// 마친 시험은 기록에 남아(의뢰 100 XP + 편별 몫) 실제 플레이처럼 레벨·숙련치 기준점에 반영된다.
import {advanceJob as gatedAdvanceJob, getJobView, learnJob as gatedLearnJob} from '../../dist/game/job-system.js';
import {JOB_QUESTS, requiredJobQuestFor} from '../../dist/game/job-quests.js';

function requiredQuestId(state, id) {
  const view = getJobView(state);
  const c = state.career || {};
  const targetStage = view.jobStage + 1;
  const req = view.jobStage === 0
    ? requiredJobQuestFor(state, {jobId:id, targetStage:1})
    : requiredJobQuestFor(state, {jobId:c.jobId, branchId:view.jobStage === 1 ? id : c.branchId, targetStage});
  return req && !req.claimed ? req.id : null;
}

export function advanceJob(state, id) {
  const questId = requiredQuestId(state, id);
  if (!questId) return gatedAdvanceJob(state, id);
  const trial = structuredClone(state);
  trial.field.quests[questId] = 'claimed';
  const result = gatedAdvanceJob(trial, id);
  return result.ok ? result : gatedAdvanceJob(state, id);
}

// 둘째 직업부터도 그 직업의 1편 입문 시험을 마쳐야 배운다. 시험과 무관한 테스트는 그 1편만 마친 것으로 두고 배운다.
export function learnJob(state, id, options) {
  const questId = 'jq.'+id+'.1';
  if (state.field?.quests?.[questId] === 'claimed') return gatedLearnJob(state, id, options);
  const trial = structuredClone(state);
  trial.field.quests[questId] = 'claimed';
  const result = gatedLearnJob(trial, id, options);
  return result.ok ? result : gatedLearnJob(state, id, options);
}

// 주어진 시험(없으면 전부)을 마친 것으로 둔 사본. 수첩 화면처럼 시험을 마친 뒤의 모습을 볼 때 쓴다.
export function withJobTrials(state, ids = null) {
  const next = structuredClone(state);
  next.field.quests ??= {};
  for (const id of ids || JOB_QUESTS.map(quest => quest.id)) next.field.quests[id] ??= 'claimed';
  return next;
}

// 시험 하나를 실제 흐름대로 끝까지 진행한다. 의뢰 창에서는 수락만 하고,
//   비-기술 단계는 장면 선택지 문장을 선언(비AI 기본 서술)으로,
//   기술 단계는 직업 수첩 기술 → 장면 턴(job-skill-trial)으로 넘어간다.
// role은 2편 방식(갈래 id)이나 3·4·5편 각오 key. 없으면 첫 선택지.
export async function playJobQuest(s, id, role) {
  const {moveTo, validateRecord} = await import('../../dist/game/engine.js');
  const {performFieldAction} = await import('../../dist/game/field-kit.js');
  const {useJobSkill} = await import('../../dist/game/job-system.js');
  const {jobQuestById, jobQuestLocalChoices, jobQuestSkill, jobStepPlace} = await import('../../dist/game/job-quests.js');
  const {advanceScene} = await import('../../dist/game/reply-turn.js');
  const go = place => {
    if (place === 'mago') place = 'tower0';
    if (s.place !== place) moveTo(s, place);
  };
  const scene = command => advanceScene(s, {...command, expectedTurn:s.turn}, false);
  const quest = jobQuestById.get(id);
  if (s.field.quests[id] !== 'active') performFieldAction(s, {type:'accept', id, expectedRevision:s.field.revision});
  for (const step of quest.steps) {
    go(jobStepPlace(s, step));
    const skill = jobQuestSkill(quest, step);
    if (skill) {
      let used = useJobSkill(s, skill.id);
      if (!used.ok) { go(s.place === 'tower0' ? 'bellgate' : 'tower0'); go(jobStepPlace(s, step)); used = useJobSkill(s, skill.id); }
      if (!used.ok || !used.sceneCommand) throw Error(id+' · '+(used.reason || '시연이 장면으로 이어지지 않았다'));
      scene(used.sceneCommand);
    } else {
      const rows = jobQuestLocalChoices(s).filter(row => row.questId === id);
      const row = rows.find(entry => !role || entry.role === role) || rows[0];
      if (!row) throw Error(id+' · '+s.place+'에서 고를 수 있는 시험 행동이 없다');
      scene({kind:'act', text:row.label});
    }
    validateRecord(s);
  }
  if (s.field.quests[id] !== 'claimed') throw Error(id+' 완료되지 않음');
  return s;
}
