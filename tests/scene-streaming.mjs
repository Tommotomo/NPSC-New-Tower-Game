import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createSceneStreamParser, projectStreamText} from '../dist/game/scene-stream-parser.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {createModelClient} from '../dist/game/model-client.js';
import {generateModelScene} from '../server/providers.js';
import {createStreamPrefs, STREAM_UNITS} from '../dist/ui/display-prefs.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {renderStreamPreview} from '../dist/ui/stream-preview.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
  };
}

function sseResponse(packets, chunkSize = 11) {
  const raw = packets.map(p => 'data: ' + (typeof p === 'string' ? p : JSON.stringify(p)) + '\r\n\r\n').join('');
  const bytes = new TextEncoder().encode(raw);
  let offset = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) { controller.close(); return; }
      controller.enqueue(bytes.slice(offset, offset + chunkSize));
      offset += chunkSize;
    },
  }), {headers: {'Content-Type': 'text/event-stream; charset=utf-8'}});
}

test('projectStreamText slices live prose by token, word, or sentence and flushes on done', () => {
  const sample = '아침 안개가 3.5m 앞까지 깔렸다. “괜찮아?” 남라온이';
  assert.equal(projectStreamText(sample, 'token', false), sample);
  assert.equal(projectStreamText(sample, 'word', false), '아침 안개가 3.5m 앞까지 깔렸다. “괜찮아?” ');
  assert.equal(projectStreamText(sample, 'sentence', false), '아침 안개가 3.5m 앞까지 깔렸다. “괜찮아?”');
  assert.equal(projectStreamText('아직 미완성', 'sentence', false), '');
  assert.equal(projectStreamText('아직 미완성', 'sentence', true), '아직 미완성');
  assert.equal(projectStreamText('첫 문단\n\n둘째 진행', 'sentence', false), '첫 문단\n\n');
});

test('createSceneStreamParser extracts standard scene entries incrementally across split escapes and ignores non-scene fields', () => {
  const payload = '```json\n' + JSON.stringify({
    version: 1,
    scene: [
      {gm: '아침 안개가 깔렸다.\n\n종루가 울린다.'},
      {speaker: '남라온', text: '서두르자. 문이 곧 열려.'},
    ],
    choices: ['탑문으로 간다.'],
    updates: [{field: 'hp', value: 10, person: null, evidence: '회복'}],
  }) + '\n```';

  const parser = createSceneStreamParser();
  const seenSnapshots = [];
  for (let i = 0; i < payload.length; i += 5) {
    parser.push(payload.slice(i, i + 5));
    const snap = parser.snapshot({unit: 'token'});
    if (snap.entries.length) seenSnapshots.push(snap);
  }
  assert.ok(seenSnapshots.length > 5, 'should emit progressive snapshots before completion');
  const finalSnap = parser.snapshot({unit: 'token', finished: true});
  assert.equal(finalSnap.sceneClosed, true);
  assert.deepEqual(finalSnap.entries, [
    {role: 'gm', text: '아침 안개가 깔렸다.\n\n종루가 울린다.', done: true},
    {role: 'companion', speaker: '남라온', text: '서두르자. 문이 곧 열려.', done: true},
  ]);
  // Ensure choices/evidence never leak into entries.
  assert.ok(!JSON.stringify(finalSnap.entries).includes('탑문으로 간다'));
  assert.ok(!JSON.stringify(finalSnap.entries).includes('회복'));
});

test('createSceneStreamParser handles Claude speaker="" narration, unicode escapes, and reversed key order', () => {
  const parser = createSceneStreamParser();
  const wire = '{"version":1,"scene":[{"speaker":"","text":"\\uC885\\uBB38\\uC131\\n\\n\\uC544\\uCE68."},{"text":"\\uAC00\\uC790!","speaker":"\\uB0A8\\uB77C\\uC628"}]}';
  for (let i = 0; i < wire.length; i += 3) parser.push(wire.slice(i, i + 3));
  const snap = parser.snapshot({unit: 'token', finished: true});
  assert.deepEqual(snap.entries, [
    {role: 'gm', text: '종문성\n\n아침.', done: true},
    {role: 'companion', speaker: '남라온', text: '가자!', done: true},
  ]);
});

test('renderStreamPreview escapes HTML and places caret only on the active final paragraph', () => {
  const live = renderStreamPreview({
    entries: [
      {role: 'gm', text: '첫 문단\n\n둘째 <script>문단', done: false},
    ],
    sceneClosed: false,
  }, {streaming: true});
  assert.match(live, /id="stage-stream-preview"/);
  assert.match(live, /둘째 &lt;script&gt;문단<span class="stage-stream-caret"/);
  assert.equal((live.match(/stage-stream-caret/g) || []).length, 1);

  const settled = renderStreamPreview({
    entries: [{role: 'companion', speaker: '남라온', text: '좋아.', done: true}],
    sceneClosed: true,
  }, {streaming: true});
  assert.match(settled, /stage-companion-entry/);
  assert.match(settled, /<span>남라온<\/span>/);
  assert.doesNotMatch(settled, /stage-stream-caret/);
});

test('streamPrefs and gameSettingsView persist and render streaming toggle and output unit options', () => {
  const storage = memoryStorage();
  const prefs = createStreamPrefs({storage});
  assert.equal(prefs.get().enabled, true);
  assert.equal(prefs.get().unit, 'token');
  assert.equal(STREAM_UNITS.length, 3);

  prefs.setUnit('sentence');
  prefs.setEnabled(false);
  const reloaded = createStreamPrefs({storage});
  assert.equal(reloaded.get().enabled, false);
  assert.equal(reloaded.get().unit, 'sentence');

  const htmlOff = gameSettingsView({streamSettings: reloaded.get()});
  assert.match(htmlOff, /data-act="set-scene-streaming" data-id="off" aria-pressed="true"/);
  assert.match(htmlOff, /data-act="set-stream-unit" data-id="sentence" aria-pressed="true" title="[^"]*" disabled/);

  reloaded.setEnabled(true);
  const htmlOn = gameSettingsView({streamSettings: reloaded.get()});
  assert.match(htmlOn, /data-act="set-scene-streaming" data-id="on" aria-pressed="true"/);
  assert.doesNotMatch(htmlOn, /data-act="set-stream-unit" data-id="sentence" aria-pressed="true" title="[^"]*" disabled/);
});

for (const provider of ['openai', 'openrouter', 'anthropic', 'gemini']) {
  test(`local-model-store streams SSE deltas for ${provider} when onDelta is supplied`, async () => {
    const storage = memoryStorage();
    const scene = {
      version: 1,
      scene: [{gm: '문을 연다.'}, {speaker: '남라온', text: '들어가자.'}],
      choices: ['안으로 들어간다.'],
      updates: [], partyEvents: [], questUpdates: [], itemUpdates: [], coinUpdates: [], discoveries: [], travel: null,
    };
    const wire = provider === 'anthropic'
      ? JSON.stringify({...scene, scene: [{speaker: '', text: '문을 연다.'}, {speaker: '남라온', text: '들어가자.'}], choices: [scene.choices], travel: []})
      : JSON.stringify(scene);

    const fetcher = async (url, options) => {
      const body = JSON.parse(options.body);
      if (provider === 'gemini') {
        assert.match(url, /:streamGenerateContent\?alt=sse$/);
        return sseResponse([
          {candidates: [{content: {parts: [{text: wire.slice(0, 20)}]}}]},
          {candidates: [{content: {parts: [{text: wire.slice(20)}]}, finishReason: 'STOP'}]},
        ]);
      }
      assert.equal(body.stream, true);
      if (provider === 'anthropic') {
        return sseResponse([
          {type: 'content_block_start', content_block: {type: 'text', text: wire.slice(0, 20)}},
          {type: 'content_block_delta', delta: {type: 'text_delta', text: wire.slice(20)}},
          {type: 'message_delta', delta: {stop_reason: 'end_turn'}},
        ]);
      }
      return sseResponse([
        {choices: [{delta: {content: wire.slice(0, 20)}}]},
        {choices: [{delta: {content: wire.slice(20)}, finish_reason: 'stop'}]},
        '[DONE]',
      ]);
    };

    const client = createLocalModelClient({fetch: fetcher, storage});
    await client.saveSettings({provider, model: 'fixture-v1', key: 'TEST-KEY'});

    const deltas = [];
    const stages = [];
    const result = await client.generate(
      {system: '장면 규칙', prompt: JSON.stringify({place: '종문성', declaration: '문을 연다.'})},
      {onDelta: text => deltas.push(text), onStage: stage => stages.push(stage)},
    );

    assert.equal(deltas.join(''), wire);
    assert.ok(deltas.length >= 2);
    assert.ok(stages.includes('streaming'));
    assert.deepEqual(JSON.parse(result.text), scene);
  });
}

test('server providers and model-client forward delta frames through NDJSON streaming', async () => {
  const answer = JSON.stringify({version: 1, scene: [{gm: '안개가 걷힌다.'}], choices: ['나아간다.'],
    updates: [], partyEvents: [], questUpdates: [], itemUpdates: [], coinUpdates: [], discoveries: [], travel: null});
  const serverDeltas = [];
  const res = await generateModelScene({
    provider: 'openai', key: 'TEST-KEY', model: 'fixture-v1',
    system: '규칙', prompt: JSON.stringify({place: '종문성', declaration: '살핀다.'}),
    onDelta: chunk => serverDeltas.push(chunk),
  }, async () => sseResponse([
    {choices: [{delta: {content: answer.slice(0, 15)}}]},
    {choices: [{delta: {content: answer.slice(15)}, finish_reason: 'stop'}]},
    '[DONE]',
  ]));
  assert.equal(serverDeltas.join(''), answer);
  assert.equal(res.text, answer);

  const clientDeltas = [];
  const fetchHost = async (url, options) => {
    if (url.endsWith('/settings')) {
      return Response.json({provider: 'openai', model: 'fixture-v1', configuredProviders: ['openai'], registeredModels: [{provider: 'openai', model: 'fixture-v1'}], roleplayInstructions: ''});
    }
    assert.equal(options.headers['X-Game-Model-Stream'], '1');
    const lines = [
      '',
      JSON.stringify({type: 'delta', text: answer.slice(0, 15)}),
      JSON.stringify({type: 'delta', text: answer.slice(15)}),
      JSON.stringify({text: answer, provider: 'openai', model: 'fixture-v1'}),
    ].join('\n') + '\n';
    return new Response(lines, {headers: {'Content-Type': 'application/x-ndjson; charset=utf-8'}});
  };
  const client = createModelClient({fetch: fetchHost});
  await client.getSettings();
  const out = await client.generate({system: '규칙', prompt: '요청'}, {onDelta: t => clientDeltas.push(t)});
  assert.equal(clientDeltas.join(''), answer);
  assert.equal(out.text, answer);
});
