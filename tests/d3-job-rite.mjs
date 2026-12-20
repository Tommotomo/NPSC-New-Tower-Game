import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {getJobView} from '../dist/game/job-system.js';
import {heroJobTrack} from '../dist/ui/views.js';

// d3-motion은 불러오는 순간 화면을 지켜보기 시작하므로, 문서가 없는 시험에서는 빈 문서를 먼저 세운다.
async function loadMotion() {
  const prev = {document: globalThis.document, window: globalThis.window, MutationObserver: globalThis.MutationObserver};
  globalThis.document = {documentElement: {dataset: {}}, body: {}, hidden: false, querySelector: () => null, querySelectorAll: () => []};
  globalThis.window = {};
  globalThis.MutationObserver = class { observe() {} };
  try { return await import('../dist/ui/d3-motion.js'); }
  finally {
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
}

test('job rite: learning a job or raising its stage is a rite; switching jobs or rewinding is not', async () => {
  const {JOB_RITE_MS, jobRiteDue, jobRiteHTML} = await loadMotion();
  assert.equal(JOB_RITE_MS, 2600);
  const at = (id, stage, count) => ({id, stage, count});
  assert.equal(jobRiteDue(null, at('swordsman', 1, 1)), false, '기록을 막 불러온 첫 화면은 의식이 아니다');
  assert.equal(jobRiteDue(at('', 0, 0), at('swordsman', 1, 1)), true, '첫 직업을 배움');
  assert.equal(jobRiteDue(at('swordsman', 1, 1), at('swordsman', 2, 1)), true, '같은 직업의 단계가 오름');
  assert.equal(jobRiteDue(at('swordsman', 2, 1), at('knight', 1, 2)), true, '둘째 직업을 배움');
  assert.equal(jobRiteDue(at('knight', 1, 2), at('swordsman', 2, 2)), false, '직업 전환은 의식이 아니다');
  assert.equal(jobRiteDue(at('swordsman', 2, 2), at('knight', 1, 2)), false);
  assert.equal(jobRiteDue(at('swordsman', 3, 1), at('swordsman', 2, 1)), false, '되감기로 단계가 내려감');
  assert.equal(jobRiteDue(at('swordsman', 2, 1), at('swordsman', 2, 1)), false);
  assert.equal(jobRiteDue(at('swordsman', 2, 1), at('', 0, 0)), false);

  const html = jobRiteHTML({emblem: 'swordsman', title: '검사', rite: '전직'});
  assert.equal((html.match(/class="d3-jobrite-line is-[trbl]"/g) || []).length, 4, '금박 테두리 네 변');
  assert.match(html, /<span class="d3-jobrite-seal"><span class="job-emblem-svg" style="width:34px;height:34px" aria-hidden="true"><svg data-ds-svg="artwork"/);
  assert.ok(html.endsWith('<span class="d3-jobrite-ribbon"><b>전직</b><i>검사</i></span>'));
  assert.ok(jobRiteHTML({emblem: 'knight', title: '<b>', rite: '각성'}).includes('<b>각성</b><i>&lt;b&gt;</i>'), '칭호는 글자로만 넣는다');
});

test('job rite: the hero job line carries what the rite watches, and the styles follow the level-up ribbon', () => {
  const state = createGame({name: '시험 등반자'});
  const career = getJobView(state);
  assert.equal(heroJobTrack(career), ' data-d3-job="" data-d3-job-stage="0" data-d3-job-count="0" data-d3-job-emblem="" data-d3-job-title="견습" data-d3-job-rite="전직"',
    '견습도 값을 적어 둬야 첫 직업을 배울 때 의식이 뜬다');
  assert.equal(heroJobTrack(null), '');
  const track = heroJobTrack({job: {id: 'swordsman'}, branch: null, stage: 1, jobStage: 1, pioneer: 0, title: '검사', roster: {learned: [{}]}});
  assert.equal(track, ' data-d3-job="swordsman" data-d3-job-stage="1" data-d3-job-count="1" data-d3-job-emblem="swordsman" data-d3-job-title="검사" data-d3-job-rite="전직"');
  assert.match(heroJobTrack({job: {id: 'swordsman'}, branch: {id: 'duelist'}, stage: 3, jobStage: 3, pioneer: 0, title: '결투가', roster: {learned: [{}, {}]}}),
    /data-d3-job-stage="3" data-d3-job-count="2" data-d3-job-emblem="duelist" data-d3-job-title="결투가" data-d3-job-rite="각성"/);
  assert.match(heroJobTrack({job: {id: 'swordsman'}, branch: {id: 'duelist'}, stage: 6, jobStage: 5, pioneer: 1, title: '결투가', roster: {learned: [{}]}}), /data-d3-job-rite="개척"/);

  const views = readFileSync(new URL('../dist/ui/views.js', import.meta.url), 'utf8');
  assert.match(views, /<span class="d3-hero-job"\$\{heroJobTrack\(model\.career\)\}>/);
  const motion = readFileSync(new URL('../dist/ui/d3-motion.js', import.meta.url), 'utf8');
  assert.match(motion, /if \(bookOpen \|\| !face \|\| document\.hidden\) return;/, '수첩을 펼친 동안에는 의식을 미룬다');
  assert.match(motion, /jobSeen = null; jobRite = null;/, '기록을 바꾸면 지켜보던 값도 지운다');
  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.d3-jobrite \{[^}]*animation:d3-jr-life 2\.6s linear var\(--d3-jr-skip,0ms\) both;/);
  assert.match(css, /\.d3-jobrite-seal \{[^}]*right:6px; top:6px; width:46px; height:46px;/, '인장은 초상 모서리에, 기울이지 않고');
  assert.ok(!/\.d3-jobrite-seal \{[^}]*rotate/.test(css));
  assert.match(css, /\.d3-jobrite-ribbon \{[^}]*height:24px;[^}]*background:var\(--d3-em\); color:var\(--d3-on-em\);/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\) \{[^}]*\.d3-jobrite[^}]*animation:none;/);
});
