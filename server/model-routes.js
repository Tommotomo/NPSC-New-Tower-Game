import {effectiveSceneLimit, INSTRUCTION_LIMIT, INSTRUCTION_LIMIT_TEXT, SYSTEM_LIMIT} from './model-limits.js';
import {resolveEffectiveEffort, validRoleEffort, validSavedEffort} from './model-effort.js';
import {deleteProviderKey, readProviderKey, readSelectedConnection, readSettings, saveInstructions, saveProviderKey, saveSettings, selectModel, setModelEffort, removeModel} from './model-vault.js';
import {generateModelScene, getProviderModels, validProviderModel} from './providers.js';
import {authenticatedUser,allowModelRequest} from './model-auth.js';
import {providerErrorMessage} from './provider-errors.js';

const providers = new Set(['openai', 'anthropic', 'gemini', 'openrouter']);
const basePath = '/api/game-model';
const resourceMethods = {
  settings: ['GET', 'PUT', 'DELETE'],
  instructions: ['PUT'],
  keys: ['PUT', 'DELETE'],
  registered: ['PUT', 'DELETE'],
  selection: ['PUT'],
  effort: ['PUT'],
  models: ['POST'],
  scene: ['POST'],
  guide: ['POST'],
  letter: ['POST'],
  summary: ['POST'],
};

function json(value, status = 200, headers = {}) {
  return Response.json(value, {status, headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  }});
}

function failure(status, code, message) {
  return Object.assign(new Error(message), {status, code});
}

function badInput() {
  return failure(400, 'invalid_input', '입력한 제공사, 모델과 요청 내용을 확인해 줘.');
}

function safeError(status, code, resource) {
  const messages = {
    invalid_input: '입력한 제공사, 모델과 요청 내용을 확인해 줘.',
    invalid_key: '제공사가 이 API 키를 승인하지 않았어. 키와 사용 권한을 확인해 줘.',
    invalid_settings: '입력한 모델 설정을 확인해 줘.',
    missing_key: '게임 설정에서 이 제공사의 API 키를 먼저 등록해 줘.',
    invalid_model: '이 키로 사용할 수 있는 모델인지 확인해 줘.',
    quota: '제공사가 사용 한도 또는 잔액 제한을 알렸어. 해당 계정의 사용량을 확인해 줘.',
    rate_limited: '모델 제공사의 요청 한도에 도달했어. 잠시 후 다시 시도해 줘.',
    incomplete_scene: resource === 'guide' ? '모델이 캐릭터 가이드를 끝까지 반환하지 않았어. 같은 답변으로 다시 시도해 줘.' : resource === 'letter' ? '모델이 편지를 끝까지 완성하지 못했어. 봉투는 닫힌 채 남았으니 다시 뜯거나 기본 서술로 읽어 줘.' : resource === 'summary' ? '모델이 장 요약을 끝까지 완성하지 못했어. 잠시 후 다시 시도할 수 있어.' : '모델이 장면을 끝까지 반환하지 않았어. 같은 턴에서 다시 받을 수 있어.',
    provider_unavailable: '모델 제공사에 연결하지 못했어. 잠시 후 다시 시도해 줘.',
    provider_timeout: '모델 응답 시간이 지났어. 제공사 사용 내역을 확인한 뒤 다시 시도해 줘.',
    vault_unavailable: '게임의 모델 설정을 열지 못했어. 잠시 후 다시 시도해 줘.',
    model_changed: '선택한 모델이 바뀌었어. 현재 모델을 확인한 뒤 다시 요청해 줘.',
    not_configured: '게임 설정에서 모델을 선택하고 API 키를 등록해 줘.',
    invalid_json: '요청 형식을 읽지 못했어.',
    invalid_instructions: `RP 지침은 ${INSTRUCTION_LIMIT_TEXT}자까지 입력할 수 있어.`,
    body_too_large: '요청 내용이 너무 길어.',
  };
  const message=Object.hasOwn(messages,code) ? messages[code] : providerErrorMessage(code);
  const known = Boolean(message) && Number.isInteger(status) && status >= 400 && status <= 599;
  return known ? {error: message, code, status} :
    {error: '게임의 모델 연결을 처리하지 못했어.', code: 'connection_failed', status: 500};
}

// Keep the browser connection open during provider reasoning. Only the terminal record
// contains the complete answer that the game can validate and commit to its turn.
function streamScene(request, options, resource, inspect, streamDeltas = false) {
  const upstream = new AbortController();
  const stop = () => upstream.abort();
  const encoder = new TextEncoder();
  let heartbeat;
  const release = () => {
    clearInterval(heartbeat);
    request.signal.removeEventListener('abort', stop);
  };
  const body = new ReadableStream({
    async start(controller) {
      if (request.signal.aborted) { controller.close(); return; }
      request.signal.addEventListener('abort', stop, {once:true});
      const keepAlive = () => controller.enqueue(encoder.encode('\n'));
      keepAlive();
      heartbeat = setInterval(keepAlive, 12_000);
      let sent=false, lastUpdate=0;
      const onTelemetry=inspect ? snapshot=>{
        if (upstream.signal.aborted) return;
        const now=Date.now();
        if (sent && !snapshot.usageFinal && now-lastUpdate<1000) return;
        const {phase,usage,usageFinal,responseModel}=snapshot;
        const telemetry=sent ? {phase,usage,usageFinal,...(responseModel ? {responseModel} : {})} : snapshot;
        controller.enqueue(encoder.encode(JSON.stringify({type:'telemetry',telemetry})+'\n'));
        if (sent) lastUpdate=now;
        sent=true;
      } : undefined;
      const onDelta = streamDeltas ? text => {
        if (upstream.signal.aborted || !text) return;
        controller.enqueue(encoder.encode(JSON.stringify({type:'delta',text})+'\n'));
      } : undefined;
      let terminal;
      try {
        terminal = await generateModelScene({...options, signal: upstream.signal, onTelemetry, onDelta});
      } catch (error) {
        terminal = {...safeError(error?.status, error?.code, resource),...(error?.telemetry ? {telemetry:error.telemetry} : {})};
      } finally {
        release();
      }
      if (!upstream.signal.aborted) {
        controller.enqueue(encoder.encode(JSON.stringify(terminal) + '\n'));
        controller.close();
      } else if (request.signal.aborted) {
        controller.error(new Error('요청이 취소됐어.'));
      }
    },
    cancel() { release(); stop(); },
  });
  return new Response(body, {headers: {
    'Content-Type':'application/x-ndjson; charset=utf-8', 'Cache-Control':'private, no-store, no-transform',
    'X-Content-Type-Options':'nosniff',
  }});
}

async function readBody(request, maxBytes) {
  const tooLarge = () => failure(413, 'body_too_large');
  if (Number(request.headers.get('content-length')) > maxBytes) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw failure(400, 'invalid_json');
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  let data;
  try {
    data = JSON.parse(await new Blob(chunks).text());
  } catch {
    throw failure(400, 'invalid_json');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw badInput();
  return data;
}

function providerField(value) {
  if (!providers.has(value)) throw badInput();
  return value;
}

function keyField(value) {
  if (value === undefined) return undefined;
  const key = typeof value === 'string' ? value.trim() : '';
  if (!/^[\x21-\x7e]{1,4096}$/u.test(key)) throw badInput();
  return key;
}

export async function handleModelRequest(request, env) {
  const url = new URL(request.url);
  const resource = url.pathname.slice(basePath.length + 1);
  if (!url.pathname.startsWith(basePath + '/') || !Object.hasOwn(resourceMethods, resource)) {
    return json({error: '이 요청 경로는 존재하지 않아.'}, 404);
  }
  const methods = resourceMethods[resource];
  if (!methods.includes(request.method)) return json({error: '지원하지 않는 요청 방식이야.'}, 405, {Allow: methods.join(', ')});
  const origin = request.headers.get('origin');
  if ((origin && origin !== url.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return json({error: '게임 화면에서 요청해 줘.'}, 403);
  }
  if (request.method !== 'GET' && request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return json({error: 'JSON 형식으로 요청해 줘.'}, 415);
  }
  const user=await authenticatedUser(request,env);
  if (!user) return json({error:'게임에 로그인한 뒤 모델 설정을 열어 줘.',code:'login_required'},401);
  if (!await allowModelRequest(env,user,resource)) {
    return json({error:'요청이 너무 많아. 잠시 후 다시 시도해 줘.',code:'rate_limited'},429,{'Retry-After':'60'});
  }
  try {
    if (request.method === 'GET') return json(await readSettings(env, user));
    const body = await readBody(request, (resource === 'scene' || resource === 'guide' || resource === 'letter' || resource === 'summary') ? 320_000 : resource === 'instructions' ? INSTRUCTION_LIMIT * 12 + 64 : 10_000);
    if (resource === 'instructions') {
      return json(await saveInstructions(env, user, body.text));
    }
    if (resource === 'keys') {
      const provider = providerField(body.provider);
      if (request.method === 'DELETE') return json(await deleteProviderKey(env, user, provider));
      return json(await saveProviderKey(env, user, provider, keyField(body.key)));
    }
    if (resource === 'effort') {
      const provider = providerField(body.provider);
      const model = typeof body.model === 'string' ? body.model.trim() : '';
      if (!validProviderModel(provider, model)) throw failure(400, 'invalid_model');
      if (!validSavedEffort(body.effort)) throw failure(400, 'invalid_settings');
      return json(await setModelEffort(env, user, provider, model, body.effort ?? ''));
    }
    if (resource === 'registered' || resource === 'selection') {
      const provider = providerField(body.provider);
      const model = typeof body.model === 'string' ? body.model.trim() : '';
      if (!validProviderModel(provider, model)) throw failure(400, 'invalid_model');
      if (resource === 'selection') return json(await selectModel(env, user, provider, model));
      if (request.method === 'DELETE') return json(await removeModel(env, user, provider, model));
      return json(await saveSettings(env, user, {provider, model}, {keepCurrent:true}));
    }
    if (resource === 'settings') {
      const provider = providerField(body.provider);
      if (request.method === 'DELETE') return json(await deleteProviderKey(env, user, provider));
      const model = typeof body.model === 'string' ? body.model.trim() : '';
      if (!validProviderModel(provider, model)) throw failure(400, 'invalid_model');
      return json(await saveSettings(env, user, {provider, model, key: keyField(body.key)}));
    }
    if (resource === 'models') {
      const provider = providerField(body.provider);
      const key = keyField(body.key) ?? await readProviderKey(env, user, provider);
      if (!key) throw failure(400, 'missing_key');
      return json({models: await getProviderModels({provider, key, signal: request.signal})});
    }
    const {system, prompt} = body;
    const extendedMemory = body.extendedMemory === true;
    const sceneLimit = effectiveSceneLimit(extendedMemory);
    if (typeof system !== 'string' || !system.trim() || typeof prompt !== 'string' || !prompt.trim() ||
        system.length > SYSTEM_LIMIT || system.length + prompt.length > sceneLimit ||
        !validRoleEffort(body.effort)) throw badInput();
    const isLetter = resource === 'letter';
    const canTarget = isLetter || resource === 'summary';
    let provider, model, key, roleplayInstructions = '', activeEffort = '';
    if (canTarget && body.targetProvider && body.targetModel) {
      provider = providerField(body.targetProvider);
      model = typeof body.targetModel === 'string' ? body.targetModel.trim() : '';
      if (!validProviderModel(provider, model)) throw failure(400, 'invalid_model');
      const settings = await readSettings(env, user);
      const isRegistered = settings.registeredModels.some(item => item.provider === provider && item.model === model) ||
        (settings.provider === provider && settings.model === model);
      if (!isRegistered) throw failure(409, 'model_changed');
      key = await readProviderKey(env, user, provider);
      roleplayInstructions = settings.roleplayInstructions || '';
      activeEffort = resolveEffectiveEffort({
        provider,
        model,
        registeredModels: settings.registeredModels,
        requestedEffort: body.effort,
      });
    } else {
      const connection = await readSelectedConnection(env, user);
      if (!connection) throw failure(409, 'not_configured');
      ({provider, model, key, roleplayInstructions} = connection);
      if ((body.expectedProvider !== undefined || body.expectedModel !== undefined) &&
          (body.expectedProvider !== provider || body.expectedModel !== model)) throw failure(409, 'model_changed');
      activeEffort = resolveEffectiveEffort({
        provider,
        model,
        registeredModels: connection.defaultEffort ? [{provider, model, effort: connection.defaultEffort}] : [],
        requestedEffort: body.effort,
      });
    }
    if (!key) throw failure(409, 'missing_key');
    // The private RP guide governs narration only. Character building and factual summaries never get it; letter gets it only when useGuide is enabled.
    const includeGuide = resource === 'scene' || (isLetter && body.useGuide === true);
    const options = {provider, key, model, system, roleplayInstructions: includeGuide ? roleplayInstructions : '', prompt, kind: resource, extendedMemory, ...(activeEffort ? {effort: activeEffort} : {})};
    const inspect=request.headers.get('x-game-model-telemetry')==='1';
    const streamDeltas=resource==='scene' && request.headers.get('x-game-model-stream')==='1';
    if (request.headers.get('accept')?.includes('application/x-ndjson')) return streamScene(request, options, resource, inspect, streamDeltas);
    return json(await generateModelScene({...options, signal: request.signal,onTelemetry:inspect ? ()=>{} : undefined}));
  } catch (error) {
    if (request.signal.aborted) return json({error: '요청이 취소됐어.', code: 'cancelled'}, 499);
    const safe = safeError(error?.status, error?.code, resource);
    return json({...safe,...(error?.telemetry ? {telemetry:error.telemetry} : {})}, safe.status);
  }
}
