import test from 'node:test';
import assert from 'node:assert/strict';
import {generateModelScene} from '../server/providers.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {createGame, act} from '../dist/game/engine.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {splitSystemForCache, splitUserPromptForCache, readSystemText, readPromptText, buildPromptCacheKey} from '../dist/game/prompt-cache.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';

const key = 'cache-test-key';
const longGuide = '개인 RP 문체 지침: 차분하고 담백한 서술을 유지한다. '.repeat(60);
const claudeScene = {
  version: 1,
  scene: [{gm: '골목에 빗방울이 떨어졌다.'}],
  choices: ['처마 아래로 선다.', '계속 걷는다.'],
  updates: [], partyEvents: [], questUpdates: [], itemUpdates: [], coinUpdates: [], discoveries: [], travel: null,
};
const claudeWire = JSON.stringify({
  ...claudeScene,
  scene: [{speaker: '', text: claudeScene.scene[0].gm}],
  choices: [claudeScene.choices],
  travel: [],
});

function anthropicStream(text, usage = {input_tokens: 100, cache_read_input_tokens: 2400, cache_creation_input_tokens: 0, output_tokens: 50}) {
  return new Response([
    {type: 'message_start', message: {model: 'claude-sonnet-4-5', usage}},
    {type: 'content_block_delta', delta: {type: 'text_delta', text}},
    {type: 'message_delta', delta: {stop_reason: 'end_turn'}, usage: {output_tokens: 50}},
  ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join(''), {headers: {'Content-Type': 'text/event-stream'}});
}

test('splitSystemForCache separates personal RP guide, static scene rules, and dynamic turn rules cleanly', () => {
  const s = createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
  act(s, '종문성 거리를 둘러본다.', 'bellgate');
  const req1 = buildTurnRequest(s, s.log.findLast(l => l.role === 'player').id);

  // 두 번째 턴: 상거래 키워드가 들어가 동적 규칙(ledgerRules)이 달라진다
  act(s, '상점 가격과 동전 값을 물어본다.', 'bellgate');
  const req2 = buildTurnRequest(s, s.log.findLast(l => l.role === 'player').id);

  const plan1 = splitSystemForCache(req1.system, {roleplayInstructions: longGuide, kind: 'scene'});
  const plan2 = splitSystemForCache(req2.system, {roleplayInstructions: longGuide, kind: 'scene'});

  assert.equal(plan1.blocks.length, 3);
  assert.equal(plan1.blocks[0].role, 'guide');
  assert.equal(plan1.blocks[1].role, 'static');
  assert.equal(plan1.blocks[2].role, 'dynamic');
  assert.equal(plan1.blocks[0].cache, true);
  assert.equal(plan1.blocks[1].cache, true);
  assert.equal(plan1.blocks[2].cache, true);

  // 동적 규칙이 바뀌어도 개인 RP 지침(0)과 고정 게임 규칙(1) 블록은 바이트 단위로 동일하다!
  assert.equal(plan1.blocks[0].text, plan2.blocks[0].text);
  assert.equal(plan1.blocks[1].text, plan2.blocks[1].text);
  assert.notEqual(plan1.blocks[2].text, plan2.blocks[2].text);
  assert.equal(plan1.cacheKey, plan2.cacheKey);

  // 재작성 추가 지침이 붙은 일회성 동적 블록은 캐시 쓰기 비용을 아끼기 위해 cache: false
  const regenPlan = splitSystemForCache(req1.system + '\n\n[이번 장면 재작성 지침]\n더 차분하게', {roleplayInstructions: longGuide, kind: 'scene'});
  assert.equal(regenPlan.blocks[0].cache, true);
  assert.equal(regenPlan.blocks[1].cache, true);
  assert.equal(regenPlan.blocks[2].cache, false);

  // 편지(useGuide: true)의 개인 지침 블록(0)은 장면 요청의 블록(0)과 바이트 단위로 일치해 캐시를 공유한다!
  const letterPlan = splitSystemForCache('편지 시스템 규칙', {roleplayInstructions: longGuide, kind: 'letter'});
  assert.equal(letterPlan.blocks[0].text, plan1.blocks[0].text);
  assert.equal(letterPlan.blocks[0].cache, true);

  // 장 요약(summary)은 25턴당 1회 호출이므로 캐시 쓰기를 걸지 않는다
  const summaryPlan = splitSystemForCache('장 요약 규칙', {kind: 'summary'});
  assert.equal(summaryPlan.cacheEnabled, false);
  assert.equal(summaryPlan.blocks.every(b => !b.cache), true);
});

test('Anthropic keeps guide + static rules + Claude format instructions inside cached blocks across turns (hosted & browser)', async () => {
  const s = createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
  act(s, '주위를 둘러본다.', 'bellgate');
  const req1 = buildTurnRequest(s, s.log.findLast(l => l.role === 'player').id);
  act(s, '상점 가격을 묻는다.', 'bellgate');
  const req2 = buildTurnRequest(s, s.log.findLast(l => l.role === 'player').id);

  for (const transport of ['hosted', 'browser']) {
    const sentBodies = [];
    const fetcher = async (_url, options) => {
      const body = JSON.parse(options.body);
      sentBodies.push(body);
      if (body.stream) return anthropicStream(claudeWire);
      return Response.json({
        model: 'claude-sonnet-4-5',
        content: [{type: 'text', text: claudeWire}],
        stop_reason: 'end_turn',
        usage: {input_tokens: 100, cache_read_input_tokens: 2400, cache_creation_input_tokens: 0, output_tokens: 50},
      });
    };

    if (transport === 'hosted') {
      const r1 = await generateModelScene({provider: 'anthropic', key, model: 'claude-sonnet-4-5', system: req1.system, roleplayInstructions: longGuide, prompt: req1.prompt, onTelemetry: () => {}}, fetcher);
      const r2 = await generateModelScene({provider: 'anthropic', key, model: 'claude-sonnet-4-5', system: req2.system, roleplayInstructions: longGuide, prompt: req2.prompt, onTelemetry: () => {}}, fetcher);
      assert.equal(r1.telemetry.usage.cacheRead, 2400);
      assert.equal(r2.telemetry.usage.cacheRead, 2400);
    } else {
      const map = new Map();
      const client = createLocalModelClient({fetch: fetcher, storage: {getItem: k => map.get(k), setItem: (k, v) => map.set(k, v)}});
      await client.saveSettings({provider: 'anthropic', model: 'claude-sonnet-4-5', key});
      await client.saveInstructions(longGuide);
      const r1 = await client.generate(req1, {onTelemetry: () => {}});
      const r2 = await client.generate(req2, {onTelemetry: () => {}});
      assert.equal(r1.telemetry.usage.cacheRead, 2400);
      assert.equal(r2.telemetry.usage.cacheRead, 2400);
    }

    assert.equal(sentBodies.length, 2);
    assert.ok(Array.isArray(sentBodies[0].system));
    assert.equal(sentBodies[0].system.length, 3);
    // Block 0(개인 지침)과 Block 1(고정 규칙 + Claude 전송 형식)이 턴이 바뀌어도 완전히 동일!
    assert.deepEqual(sentBodies[0].system[0], sentBodies[1].system[0]);
    assert.deepEqual(sentBodies[0].system[1], sentBodies[1].system[1]);
    assert.deepEqual(sentBodies[0].system[0].cache_control, {type: 'ephemeral'});
    assert.deepEqual(sentBodies[0].system[1].cache_control, {type: 'ephemeral'});
    assert.match(sentBodies[0].system[1].text, /\[Claude 전송 형식\]/);
    assert.notEqual(sentBodies[0].system[2].text, sentBodies[1].system[2].text);
    assert.ok(readSystemText(sentBodies[0], 'anthropic').includes(longGuide));
  }
});

test('OpenRouter enables explicit cache_control blocks for anthropic/* models and keeps string content for other models', async () => {
  const answer = JSON.stringify(claudeScene);
  const bodies = [];
  const fetcher = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return new Response([
      {choices: [{delta: {content: answer}, finish_reason: 'stop'}]},
      {choices: [], usage: {prompt_tokens: 1000, completion_tokens: 50, total_tokens: 1050, prompt_tokens_details: {cached_tokens: 800}}},
    ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join(''), {headers: {'Content-Type': 'text/event-stream'}});
  };

  const claudeRes = await generateModelScene({
    provider: 'openrouter', key, model: 'anthropic/claude-sonnet-4-5',
    system: '게임 규칙', roleplayInstructions: longGuide, prompt: '{"action":"살핀다"}', onTelemetry: () => {},
  }, fetcher);
  assert.equal(claudeRes.telemetry.usage.cacheRead, 800);
  assert.ok(Array.isArray(bodies[0].messages[0].content));
  assert.deepEqual(bodies[0].messages[0].content[0].cache_control, {type: 'ephemeral'});

  await generateModelScene({
    provider: 'openrouter', key, model: 'openai/gpt-5',
    system: '게임 규칙', roleplayInstructions: longGuide, prompt: '{"action":"살핀다"}', onTelemetry: () => {},
  }, fetcher);
  assert.equal(typeof bodies[1].messages[0].content, 'string', '비-Anthropic OpenRouter 모델은 문자열 시스템 프롬프트 유지');
});

test('OpenAI sends deterministic opaque prompt_cache_key and falls back cleanly if rejected with HTTP 400', async () => {
  const answer = JSON.stringify(claudeScene);
  const bodies = [];
  let rejectCacheKey = true;
  const fetcher = async (_url, options) => {
    const body = JSON.parse(options.body);
    bodies.push(body);
    if (rejectCacheKey && body.prompt_cache_key) {
      rejectCacheKey = false;
      return Response.json({error: {message: 'Unknown parameter: prompt_cache_key'}}, {status: 400});
    }
    return new Response([
      {choices: [{delta: {content: answer}, finish_reason: 'stop'}]},
      {choices: [], usage: {prompt_tokens: 2000, completion_tokens: 60, total_tokens: 2060, prompt_tokens_details: {cached_tokens: 1500}}},
    ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join(''), {headers: {'Content-Type': 'text/event-stream'}});
  };

  const res = await generateModelScene({
    provider: 'openai', key, model: 'gpt-5',
    system: '게임 규칙', roleplayInstructions: longGuide, prompt: '{"action":"살핀다"}', onTelemetry: () => {},
  }, fetcher);

  assert.equal(bodies.length, 2, 'prompt_cache_key 거절 시 1회 자동 재시도');
  assert.match(bodies[0].prompt_cache_key, /^npsc-scene-[0-9a-f]{16}$/);
  assert.ok(!bodies[0].prompt_cache_key.includes(key));
  assert.ok(!bodies[0].prompt_cache_key.includes('개인'));
  assert.equal(bodies[1].prompt_cache_key, undefined);
  assert.equal(res.telemetry.usage.cacheRead, 1500);
  assert.equal(buildPromptCacheKey('scene', 'a', 'b'), buildPromptCacheKey('scene', 'a', 'b'));
});

test('Anthropic and OpenRouter Gemini cache the stable user scene prefix across turns even when switching speakers', async () => {
  const s = createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
  for (const p of ['원새벽', '백해든', '미리암']) changeParty(s, 'join', p);
  changeParty(s, 'meet', '모세');

  // Turn 1 settles opening title & initial greeting; compare ordinary consecutive turns (Turn 2 vs Turn 3).
  advanceScene(s, {kind: 'act', text: '종문성 거리를 잠시 둘러본다.', expectedTurn: s.turn}, false);

  advanceScene(s, {kind: 'act', text: '모세에게 오늘 하늘이 맑다고 말한다.', expectedTurn: s.turn}, true);
  const r1 = buildSceneRequest(s, s.pendingReply.id);
  finishScene(s, s.pendingReply.id);

  advanceScene(s, {kind: 'act', text: '라온에게도 잠깐 쉬어 가자고 말한다.', expectedTurn: s.turn}, true);
  const r2 = buildSceneRequest(s, s.pendingReply.id);

  const split1 = splitUserPromptForCache(r1.prompt, 'scene');
  const split2 = splitUserPromptForCache(r2.prompt, 'scene');
  assert.ok(split1 && split2, 'real scene prompts split cleanly at the volatile tail');
  assert.equal(split1.stablePrefix, split2.stablePrefix, 'stable user prefix stays byte-identical across speaker switches');
  assert.equal(split1.stablePrefix + split1.volatileTail, r1.prompt);

  const bodies = [];
  const anthropicFetcher = async (_url, options) => {
    bodies.push(JSON.parse(options.body));
    return anthropicStream(claudeWire);
  };
  await generateModelScene({provider: 'anthropic', key, model: 'claude-sonnet-4-5', system: r1.system, roleplayInstructions: longGuide, prompt: r1.prompt, onTelemetry: () => {}}, anthropicFetcher);
  await generateModelScene({provider: 'anthropic', key, model: 'claude-sonnet-4-5', system: r2.system, roleplayInstructions: longGuide, prompt: r2.prompt, onTelemetry: () => {}}, anthropicFetcher);

  assert.ok(Array.isArray(bodies[0].messages[0].content));
  assert.equal(bodies[0].messages[0].content.length, 2);
  assert.deepEqual(bodies[0].messages[0].content[0].cache_control, {type: 'ephemeral'});
  assert.equal(bodies[0].messages[0].content[0].text, bodies[1].messages[0].content[0].text);
  assert.equal(readPromptText(bodies[0], 'anthropic'), r1.prompt);
  const breakpoints = bodies[0].system.filter(b => b.cache_control).length + bodies[0].messages[0].content.filter(b => b.cache_control).length;
  assert.ok(breakpoints <= 4, 'never exceeds Anthropic 4-breakpoint limit');

  const orBodies = [];
  const orFetcher = async (_url, options) => {
    orBodies.push(JSON.parse(options.body));
    return new Response([
      {choices: [{delta: {content: JSON.stringify(claudeScene)}, finish_reason: 'stop'}]},
      {choices: [], usage: {prompt_tokens: 2000, completion_tokens: 50, total_tokens: 2050}},
    ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join(''), {headers: {'Content-Type': 'text/event-stream'}});
  };
  await generateModelScene({
    provider: 'openrouter', key, model: 'google/gemini-2.5-pro',
    system: r1.system, roleplayInstructions: longGuide, prompt: r1.prompt, onTelemetry: () => {},
  }, orFetcher);
  assert.ok(Array.isArray(orBodies[0].messages[0].content), 'OpenRouter Gemini enables explicit cache blocks on system');
  assert.ok(Array.isArray(orBodies[0].messages[1].content), 'OpenRouter Gemini enables explicit cache blocks on user scene prefix');
  assert.deepEqual(orBodies[0].messages[1].content[0].cache_control, {type: 'ephemeral'});
});
