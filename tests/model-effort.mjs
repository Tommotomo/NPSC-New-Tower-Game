import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyModelEffort,
  clampEffortToModel,
  effortOutputLimit,
  modelEffortCapabilities,
  resolveEffectiveEffort,
} from '../dist/game/model-effort.js';
import {createModelClient} from '../dist/game/model-client.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {classifyProviderBadRequest} from '../dist/game/provider-errors.js';
import {createGame, validateRecord, validateUI} from '../dist/game/engine.js';
import {updateMailSettings} from '../dist/game/mail.js';
import {updateChronicleSettings} from '../dist/game/chapter-memory.js';
import {answerOoc} from '../dist/game/ooc.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {modelSettingsForm} from '../dist/ui/model-settings.js';
import {modelPicker} from '../dist/ui/reply-controls.js';
import {requestHistorySection} from '../dist/ui/request-history.js';
import rawWorker from '../server/index.js';
import {AUTH_SECRET, signedRequest} from './support/signed-request.mjs';
import {createTestD1} from './support/game-test-d1.mjs';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

function sse(packets) {
  return new Response(
    packets.map(p => 'data: ' + JSON.stringify(p) + '\n\n').join(''),
    {headers: {'content-type': 'text/event-stream'}},
  );
}

const VALID_SCENE_JSON = JSON.stringify({
  version: 1,
  scene: [{gm: '아침 햇살이 종문성 광장을 비췄다.'}],
  choices: ['주변을 살핀다'],
  updates: [],
  partyEvents: [],
  questUpdates: [],
  itemUpdates: [],
  coinUpdates: [],
  discoveries: [],
  travel: null,
});

const VALID_CLAUDE_WIRE_JSON = JSON.stringify({
  version: 1,
  scene: [{speaker: '', text: '아침 햇살이 종문성 광장을 비췄다.'}],
  choices: [['주변을 살핀다']],
});

const VALID_LETTER_JSON = JSON.stringify({
  version: 1,
  greeting: '잘 지내고 있니?',
  paragraphs: ['종문성에도 아침 안개가 걷히고 따뜻한 바람이 불기 시작했어. 탑을 오르느라 지치지 않았는지 늘 궁금해. 돌아오면 따뜻한 차 한 잔 같이 마시자.'],
  closing: '몸 조심해.',
  signature: '남라온',
  postscript: '',
  gist: '안부와 차 한 잔 약속',
});

const VALID_SUMMARY_JSON = JSON.stringify({
  version: 1,
  title: '종문성의 첫 아침',
  summary: [
    '종문성 광장에서 첫 발걸음을 뗐다.',
    '길드 게시판을 확인하고 준비를 마쳤다.',
    '동료와 다음 행선지를 상의했다.',
  ],
  characterNotes: [{person: '남라온', notes: ['함께 광장을 둘러보며 안부를 나눴다.']}],
});

test('제공사·모델별 답변 수준 지원 여부와 허용 단계가 정확히 판별된다', () => {
  assert.deepEqual(modelEffortCapabilities('openai', 'gpt-5.5-2026-04-23').levels, ['none', 'low', 'medium', 'high', 'xhigh']);
  assert.deepEqual(modelEffortCapabilities('openai', 'gpt-5.4').levels, ['none', 'low', 'medium', 'high', 'xhigh']);
  assert.deepEqual(modelEffortCapabilities('openai', 'gpt-5.1').levels, ['none', 'low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('openai', 'gpt-5-mini').levels, ['minimal', 'low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('openai', 'o3').levels, ['low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('openai', 'o4-mini').levels, ['low', 'medium', 'high']);
  assert.equal(modelEffortCapabilities('openai', 'gpt-4o').supported, false);
  assert.equal(modelEffortCapabilities('openai', 'gpt-4.1').supported, false);
  assert.equal(modelEffortCapabilities('openai', 'gpt-5-chat-latest').supported, false);
  assert.equal(modelEffortCapabilities('openai', 'o1-mini').supported, false);

  assert.deepEqual(modelEffortCapabilities('anthropic', 'claude-opus-4-7').levels, ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.deepEqual(modelEffortCapabilities('anthropic', 'claude-opus-4-6').levels, ['low', 'medium', 'high', 'max']);
  assert.deepEqual(modelEffortCapabilities('anthropic', 'claude-sonnet-4-6').levels, ['low', 'medium', 'high', 'max']);
  const opus45 = modelEffortCapabilities('anthropic', 'claude-opus-4-5-20251101');
  assert.deepEqual(opus45.levels, ['low', 'medium', 'high']);
  assert.equal(opus45.beta, 'effort-2025-11-24');
  const sonnet45 = modelEffortCapabilities('anthropic', 'claude-sonnet-4-5');
  assert.deepEqual(sonnet45.levels, ['none', 'low', 'medium', 'high']);
  assert.equal(sonnet45.transport, 'anthropic-thinking');
  assert.equal(modelEffortCapabilities('anthropic', 'claude-3-5-sonnet-20241022').supported, false);

  assert.deepEqual(modelEffortCapabilities('gemini', 'models/gemini-2.5-pro').levels, ['low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('gemini', 'gemini-2.5-flash').levels, ['none', 'low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('gemini', 'gemini-3-flash').levels, ['minimal', 'low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('gemini', 'gemini-3.1-pro-preview').levels, ['low', 'medium', 'high']);
  assert.deepEqual(modelEffortCapabilities('gemini', 'gemini-4-argon').levels, ['low', 'medium', 'high']);
  assert.equal(modelEffortCapabilities('gemini', 'gemini-2.0-flash').supported, false);

  assert.deepEqual(modelEffortCapabilities('openrouter', 'openai/gpt-5.5:nitro').levels, ['none', 'low', 'medium', 'high', 'xhigh']);
  assert.deepEqual(modelEffortCapabilities('openrouter', 'anthropic/claude-opus-4.6').levels, ['low', 'medium', 'high', 'xhigh']);
  assert.deepEqual(modelEffortCapabilities('openrouter', 'deepseek/deepseek-r1').levels, ['low', 'medium', 'high']);
  assert.equal(modelEffortCapabilities('openrouter', 'openai/gpt-4o').supported, false);
});

test('모델 전환 시 답변 수준 안전 보정과 제공사별 요청 본문·출력 한도가 정확히 적용된다', () => {
  assert.equal(clampEffortToModel('anthropic', 'claude-opus-4-6', 'xhigh'), 'max');
  assert.equal(clampEffortToModel('openai', 'gpt-5.5-2026-04-23', 'max'), 'xhigh');
  assert.equal(clampEffortToModel('openai', 'o3', 'xhigh'), 'high');
  assert.equal(clampEffortToModel('openai', 'gpt-5', 'none'), 'minimal');
  assert.equal(clampEffortToModel('gemini', 'gemini-2.5-pro', 'none'), 'low');
  assert.equal(clampEffortToModel('openai', 'gpt-4o', 'high'), '');

  assert.equal(effortOutputLimit('openai', 'gpt-5.5', 4096, 4096, ''), 4096);
  assert.equal(effortOutputLimit('openai', 'gpt-5.5', 4096, 4096, 'low'), 4096);
  assert.equal(effortOutputLimit('openai', 'gpt-5.5', 4096, 4096, 'medium'), 8192);
  assert.equal(effortOutputLimit('openai', 'gpt-5.5', 4096, 4096, 'high'), 12288);
  assert.equal(effortOutputLimit('openai', 'gpt-5.5', 4096, 4096, 'xhigh'), 16384);

  const opus45Headers = {};
  const opus45Body = applyModelEffort({model: 'claude-opus-4-5-20251101'}, opus45Headers, 'anthropic', 'claude-opus-4-5-20251101', 'high');
  assert.equal(opus45Body.output_config.effort, 'high');
  assert.equal(opus45Headers['anthropic-beta'], 'effort-2025-11-24');

  const gemini25Body = applyModelEffort({generationConfig: {maxOutputTokens: 8192}}, {}, 'gemini', 'gemini-2.5-flash', 'none');
  assert.deepEqual(gemini25Body.generationConfig.thinkingConfig, {thinkingBudget: 0});

  const gemini3Body = applyModelEffort({generationConfig: {maxOutputTokens: 12288}}, {}, 'gemini', 'gemini-3.1-pro', 'high');
  assert.deepEqual(gemini3Body.generationConfig.thinkingConfig, {thinkingLevel: 'HIGH'});

  assert.equal(
    classifyProviderBadRequest({error: {param: 'reasoning_effort', message: 'Unsupported value: minimal'}}).code,
    'unsupported_effort',
  );
});

test('브라우저 직접 연결에서 모델별 기본 수준과 호출별 개별 덮어쓰기 및 장 요약 전용 모델이 독립 동작한다', async () => {
  const storage = memoryStorage();
  const history = createModelRequestHistory({storage: () => storage});
  const captured = [];

  const client = createModelClient({
    localFallback: true,
    storage,
    history,
    fetch: async (url, options) => {
      if (url === '/api/game-model/settings') return Response.json({}, {status: 404});
      const body = JSON.parse(options.body);
      captured.push({url, headers: options.headers, body});
      if (url.includes('api.anthropic.com')) {
        return Response.json({content: [{type: 'text', text: VALID_CLAUDE_WIRE_JSON}], stop_reason: 'end_turn'});
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        return Response.json({
          candidates: [{content: {parts: [{text: VALID_SUMMARY_JSON}]}, finishReason: 'STOP'}],
        });
      }
      const isLetter = body.response_format?.json_schema?.name === 'tower_letter_v1';
      return Response.json({
        choices: [{message: {content: isLetter ? VALID_LETTER_JSON : VALID_SCENE_JSON}, finish_reason: 'stop'}],
      });
    },
  });

  await client.getSettings();
  await client.saveKey('openai', 'sk-openai-fixture');
  await client.saveKey('anthropic', 'sk-anthropic-fixture');
  await client.saveKey('gemini', 'sk-gemini-fixture');
  await client.registerModel('openai', 'gpt-5.5-2026-04-23');
  await client.registerModel('anthropic', 'claude-opus-4-6');
  await client.registerModel('gemini', 'gemini-2.5-flash');

  // 등록 모델별 기본 답변 수준 각각 세팅
  await client.setModelEffort('openai', 'gpt-5.5-2026-04-23', 'high');
  await client.setModelEffort('anthropic', 'claude-opus-4-6', 'max');
  const savedSettings = await client.setModelEffort('gemini', 'gemini-2.5-flash', 'low');
  assert.deepEqual(savedSettings.registeredModels, [
    {provider: 'openai', model: 'gpt-5.5-2026-04-23', effort: 'high'},
    {provider: 'anthropic', model: 'claude-opus-4-6', effort: 'max'},
    {provider: 'gemini', model: 'gemini-2.5-flash', effort: 'low'},
  ]);

  // 1) 장면 호출: 등록 모델 기본 수준('high') 자동 적용
  await client.selectModel('openai', 'gpt-5.5-2026-04-23');
  await client.generate({system: '게임 규칙', prompt: '{"rpFocus":false}'});
  assert.equal(captured.at(-1).body.reasoning_effort, 'high');
  assert.equal(captured.at(-1).body.max_completion_tokens, 12288);

  // 2) 같은 장면 모델에서 OOC 호출만 'low'로 개별 덮어쓰기
  const state = createGame({name: '서연'});
  state.ui.sceneEffort = 'xhigh';
  state.ui.oocEffort = 'low';
  validateUI(state.ui);
  await answerOoc(state, '현재 내 위치는 어디야?', {client});
  assert.equal(captured.at(-1).body.reasoning_effort, 'low');
  assert.equal(captured.at(-1).body.max_completion_tokens, 4096);

  // 3) 편지 호출: 같은 모델을 쓰되 'default'(제공사 기본값)로 덮어쓰면 reasoning_effort 생략
  await client.letter({system: '편지 규칙', prompt: '안부 편지', effort: 'default'});
  assert.equal(captured.at(-1).body.reasoning_effort, undefined);

  // 4) 장 요약 호출: 별도 모델(gemini-2.5-flash)을 타겟으로 지정하면 그 모델의 기본 수준('low' -> thinkingBudget: 1024) 적용
  await client.summary({
    system: '요약 규칙',
    prompt: '1~10턴 기록',
    targetProvider: 'gemini',
    targetModel: 'gemini-2.5-flash',
  });
  assert.match(captured.at(-1).url, /gemini-2\.5-flash/);
  assert.deepEqual(captured.at(-1).body.generationConfig.thinkingConfig, {thinkingBudget: 1024});

  // 5) Anthropic Opus 4.6 장면 호출: output_config.effort와 output_config.format이 함께 공존
  await client.selectModel('anthropic', 'claude-opus-4-6');
  await client.generate({system: '게임 규칙', prompt: '{"rpFocus":false}'});
  assert.equal(captured.at(-1).body.output_config.effort, 'max');
  assert.equal(captured.at(-1).body.output_config.format.type, 'json_schema');
  assert.equal(captured.at(-1).body.max_tokens, 16384);

  // 요청 기록에 전송된 답변 수준이 남는다
  const historyHtml = requestHistorySection(history.list());
  assert.match(historyHtml, /답변 수준 최대 \(max\)/);
  assert.match(historyHtml, /답변 수준 높음 \(high\)/);
});

test('Worker(D1) 경로에서도 모델별 기본 답변 수준 저장과 장 요약 전용 모델·수준 덮어쓰기가 동작한다', async t => {
  const DB = createTestD1();
  t.after(() => DB.raw.close());
  const env = {
    DB,
    TOWER_KEY_ENCRYPTION: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
  };
  const game = 'https://tower.example';
  const base = game + '/api/game-model/';
  const user = 'effort-climber';
  const headers = {'oai-authenticated-user-id': user, Origin: game, 'Content-Type': 'application/json'};
  const worker = {
    async fetch(request) {
      return rawWorker.fetch(await signedRequest(request, user), {...env, TOWER_AUTH_SECRET: AUTH_SECRET});
    },
  };

  await worker.fetch(new Request(base + 'keys', {method: 'PUT', headers, body: JSON.stringify({provider: 'openai', key: 'sk-oa-test'})}));
  await worker.fetch(new Request(base + 'keys', {method: 'PUT', headers, body: JSON.stringify({provider: 'anthropic', key: 'sk-ant-test'})}));
  await worker.fetch(new Request(base + 'registered', {method: 'PUT', headers, body: JSON.stringify({provider: 'openai', model: 'gpt-5.5-2026-04-23'})}));
  await worker.fetch(new Request(base + 'registered', {method: 'PUT', headers, body: JSON.stringify({provider: 'anthropic', model: 'claude-sonnet-4-6'})}));

  const putEffort = await worker.fetch(new Request(base + 'effort', {
    method: 'PUT',
    headers,
    body: JSON.stringify({provider: 'openai', model: 'gpt-5.5-2026-04-23', effort: 'xhigh'}),
  }));
  assert.equal(putEffort.status, 200);
  const afterEffort = await putEffort.json();
  assert.deepEqual(
    afterEffort.registeredModels.find(m => m.provider === 'openai'),
    {provider: 'openai', model: 'gpt-5.5-2026-04-23', effort: 'xhigh'},
  );

  // 기본값으로 되돌리면 effort 속성이 제거되어 기존 형식과 동일해진다
  await worker.fetch(new Request(base + 'effort', {
    method: 'PUT',
    headers,
    body: JSON.stringify({provider: 'anthropic', model: 'claude-sonnet-4-6', effort: 'medium'}),
  }));
  const cleared = await (await worker.fetch(new Request(base + 'effort', {
    method: 'PUT',
    headers,
    body: JSON.stringify({provider: 'openai', model: 'gpt-5.5-2026-04-23', effort: 'default'}),
  }))).json();
  assert.deepEqual(
    cleared.registeredModels.find(m => m.provider === 'openai'),
    {provider: 'openai', model: 'gpt-5.5-2026-04-23'},
  );

  const upstreamBodies = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const sent = JSON.parse(opts.body);
    upstreamBodies.push({url, sent});
    return sse([
      {type: 'content_block_delta', delta: {type: 'text_delta', text: VALID_SUMMARY_JSON}},
      {type: 'message_delta', delta: {stop_reason: 'end_turn'}},
    ]);
  });

  // 장면 모델이 openai여도 summary는 targetProvider/targetModel(anthropic/claude-sonnet-4-6)과 덮어쓴 effort('low')로 호출된다
  const sumRes = await worker.fetch(new Request(base + 'summary', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      system: '요약 지침',
      prompt: '턴 로그',
      targetProvider: 'anthropic',
      targetModel: 'claude-sonnet-4-6',
      effort: 'low',
    }),
  }));
  assert.equal(sumRes.status, 200);
  assert.equal(upstreamBodies.length, 1);
  assert.equal(upstreamBodies[0].sent.model, 'claude-sonnet-4-6');
  assert.equal(upstreamBodies[0].sent.output_config.effort, 'low');
  assert.equal(upstreamBodies[0].sent.output_config.format.type, 'json_schema');
});

test('게임 설정 안에서만 호출별·모델별 답변 수준이 노출되고 메인 입력줄에는 추가되지 않는다', () => {
  const state = createGame({name: '백한결'});
  updateMailSettings(state, {letterModel: 'anthropic:claude-opus-4-6', letterEffort: 'medium'});
  updateChronicleSettings(state, {summaryModel: 'openai:gpt-4o', summaryEffort: 'low'});
  state.ui.sceneEffort = 'high';
  state.ui.oocEffort = 'low';
  validateRecord(state);

  const modelStatus = {
    phase: 'ready',
    provider: 'openai',
    model: 'gpt-5.5-2026-04-23',
    configuredProviders: ['openai', 'anthropic'],
    registeredModels: [
      {provider: 'openai', model: 'gpt-5.5-2026-04-23', effort: 'medium'},
      {provider: 'openai', model: 'gpt-4o'},
      {provider: 'anthropic', model: 'claude-opus-4-6', effort: 'high'},
    ],
    roleplayInstructions: '',
  };

  const settingsHtml = gameSettingsView({state, activeTab: 'ai', modelStatus});
  assert.match(settingsHtml, /data-ui-setting="sceneEffort"/);
  assert.match(settingsHtml, /data-ui-setting="oocEffort"/);
  assert.match(settingsHtml, /data-mail-setting="letterEffort"/);
  assert.match(settingsHtml, /data-chronicle-setting="summaryModel"/);
  // 장 요약 모델로 고른 gpt-4o는 답변 수준 선택을 지원하지 않으므로 드롭다운 대신 고정 배지가 표시된다
  assert.doesNotMatch(settingsHtml, /data-chronicle-setting="summaryEffort"/);
  assert.match(settingsHtml, /답변 수준 고정/);

  // 모델 연결 서브페이지는 raw <select> 없이 wa-select 기반으로 렌더링된다
  const subpageHtml = gameSettingsView({state, modelOpen: true});
  assert.ok(subpageHtml.includes(modelSettingsForm()));
  assert.doesNotMatch(subpageHtml, /<select\b/);

  // 메인 입력줄의 모델 선택기에는 답변 수준 컨트롤이 추가되지 않는다
  const composerPicker = modelPicker(modelStatus, {practice: false});
  assert.doesNotMatch(composerPicker, /effort|답변 수준/);
});
