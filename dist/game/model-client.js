import {effectiveSceneLimit, SYSTEM_LIMIT} from './model-limits.js';
import {isKnownEffortLevel, validRoleEffort} from './model-effort.js';
import {createLocalModelClient} from './local-model-store.js';
import {outputWasTruncated} from './provider-telemetry.js';
import {providerErrorMessage} from './provider-errors.js';

// The Worker sends blank heartbeat lines, optional usage/delta frames, then one result.
async function readGenerationFrames(response, onTelemetry, onDelta) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', terminal = null, telemetry = null;
  function consume(line) {
    if (!line.trim()) return;
    const packet = JSON.parse(line);
    if (terminal) throw new Error('모델 응답 기록의 순서를 확인할 수 없어.');
    if (packet?.type === 'telemetry') {
      telemetry = {...telemetry,...packet.telemetry};
      onTelemetry?.(telemetry);
    } else if (packet?.type === 'delta') {
      if (typeof packet.text === 'string' && packet.text) {
        try { onDelta?.(packet.text); } catch { /* Preview callbacks never interrupt generation. */ }
      }
    } else terminal = packet;
  }
  try {
    for (;;) {
      const {done, value} = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, {stream:true});
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        consume(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
      }
      if (done) break;
    }
    consume(buffer);
    return terminal;
  } catch (error) {
    await reader.cancel().catch(() => {});
    if (error instanceof SyntaxError) throw new Error('게임 모델 서버의 응답 기록을 읽을 수 없어.');
    throw error;
  } finally { reader.releaseLock(); }
}

// Public preferences only. Stored credentials are resolved by the game's server,
// or fall back to browser-local storage when deployed on a static host (404).
export function createModelClient({fetch: send = globalThis.fetch.bind(globalThis), onChange = () => {}, localFallback = false, storage, history} = {}) {
  let status = {phase:'connecting', provider:'', model:'', message:'게임 모델 설정을 확인하고 있어.'};
  let reading, revision = 0;
  let local = null;
  const generations = new Map();
  let edits = Promise.resolve();

  function announce(next) {
    status = Object.freeze(next);
    onChange(status);
  }

  function enableLocal() {
    local ??= createLocalModelClient({fetch:send, storage:storage ?? globalThis.localStorage, onChange:announce});
    return local;
  }

  function applySettings(value) {
    if (!value || typeof value.provider !== 'string' || typeof value.model !== 'string' ||
        !Array.isArray(value.configuredProviders)) throw new Error('게임 모델 설정을 읽을 수 없어.');
    const {provider,model,configuredProviders} = value;
    const registeredModels = Array.isArray(value.registeredModels)
      ? value.registeredModels.map(item => (item && isKnownEffortLevel(item.effort)
        ? {provider: item.provider, model: item.model, effort: item.effort}
        : {provider: item.provider, model: item.model}))
      : (provider && model ? [{provider,model}] : []);
    const ready = Boolean(model && provider && configuredProviders.includes(provider));
    announce({phase:ready ? 'ready' : 'needs-settings',provider,model,registeredModels,configuredProviders,
      message:ready ? '' : '게임 설정에서 모델과 API 키를 등록해 줘.'});
    return {provider,model,configuredProviders:[...configuredProviders],registeredModels,roleplayInstructions:value.roleplayInstructions ?? ''};
  }

  async function request(path, method, body, timeout, controller = new AbortController(), onTelemetry, onStage, onDelta) {
    const timer = setTimeout(() => controller.abort(),timeout);
    try {
      const generation = path === 'scene' || path === 'guide' || path === 'letter' || path === 'summary';
      const wantDeltas = path === 'scene' && typeof onDelta === 'function';
      const accept = generation ? 'application/x-ndjson, application/json' : 'application/json';
      if (generation) onStage?.('requesting');
      const response = await send('/api/game-model/' + path,{
        method, credentials:'same-origin', mode:'same-origin', cache:'no-store', redirect:'error',
        headers:{'Accept':accept, ...(body ? {'Content-Type':'application/json'} : {}),
          ...(onTelemetry ? {'X-Game-Model-Telemetry':'1'} : {}),
          ...(wantDeltas ? {'X-Game-Model-Stream':'1'} : {})},
        ...(body ? {body:JSON.stringify(body)} : {}), signal:controller.signal,
      });
      const streaming = (onTelemetry || wantDeltas) && response.headers.get('content-type')?.includes('application/x-ndjson');
      if (generation && response.ok) onStage?.(streaming ? 'streaming' : 'receiving');
      const data = streaming && response.body ? await readGenerationFrames(response, onTelemetry, onDelta) : await response.json().catch(() => null);
      const streamError = generation && response.ok && typeof data?.error === 'string';
      if (!response.ok || !data || streamError) {
        const error = new Error(typeof data?.error === 'string' ? data.error : '게임 모델 서버의 응답을 확인할 수 없어.');
        error.code = data?.code;
        if (data?.telemetry && onTelemetry) error.telemetry = data.telemetry;
        error.status = streamError && Number.isInteger(data.status) ? data.status : response.status;
        throw error;
      }
      return data;
    } catch (error) {
      if (controller.signal.aborted) {
        if (controller.signal.reason === 'cancel-letter' || (path === 'letter' && controller.signal.reason === 'pagehide')) {
          throw Object.assign(new Error('편지 요청을 중단했어. 봉투는 닫힌 채 남았어.'),{code:'cancelled'});
        }
        if (controller.signal.reason === 'cancel-summary' || (path === 'summary' && controller.signal.reason === 'pagehide')) {
          throw Object.assign(new Error('장 요약 요청을 중단했어.'),{code:'cancelled'});
        }
        if (controller.signal.reason === 'cancel-guide' || (path === 'guide' && controller.signal.reason === 'pagehide')) {
          throw Object.assign(new Error('캐릭터 가이드 요청을 중단했어.'),{code:'cancelled'});
        }
        if (controller.signal.reason === 'user-cancel') {
          throw Object.assign(new Error('장면 생성 요청을 중단했어. 같은 턴을 다시 받거나 기본 서술로 마칠 수 있어.'),{code:'cancelled'});
        }
        if (controller.signal.reason === 'pagehide') throw Object.assign(new Error('장면 요청이 중단됐어. 기록에서 같은 턴을 다시 받을 수 있어.'),{code:'cancelled'});
        throw new Error(path === 'scene' || path === 'guide' || path === 'letter' || path === 'summary' ? '모델 응답 시간이 지났어. 사용 내역을 확인한 뒤 다시 받아 줘.' : '게임 모델 서버의 응답 시간이 지났어.');
      }
      if (error instanceof TypeError) throw new Error('게임 모델 서버에 연결하지 못했어. 연결 상태를 확인해 줘.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  function getSettings() {
    if (local) return local.getSettings();
    if (reading) return reading;
    const started = revision;
    // A read started before a successful local settings change cannot overwrite it.
    const pending = request('settings','GET',null,15000).then(data => {
      if (started !== revision) return getSettings();
      return applySettings(data);
    }, error => {
      if (localFallback && (error?.status === 404 || error?.status === 405)) {
        return enableLocal().getSettings();
      }
      if (started !== revision) return getSettings();
      announce({phase:'error',provider:'',model:'',message:error.message});
      throw error;
    }).finally(() => { if (reading === pending) reading = null; });
    reading = pending;
    return pending;
  }

  function edit(path,method,body) {
    // The guide and connection forms can save independently. Apply their snapshots in write order.
    const pending = edits.then(async () => {
      const data = await request(path,method,body,20000);
      revision++;
      reading = null;
      return applySettings(data);
    });
    edits = pending.catch(()=>{});
    return pending;
  }

  async function generate(path, {system,prompt,useGuide,targetProvider,targetModel,extendedMemory,effort} = {}, {signal, onTelemetry, onStage, onStart, onDelta} = {}) {
    const guide = path === 'guide';
    const isLetter = path === 'letter';
    const isSummary = path === 'summary';
    const canTarget = isLetter || isSummary;
    if (generations.has(path)) {
      throw new Error(guide ? '이전 캐릭터 가이드의 응답을 기다리고 있어.' : isLetter ? '이전 편지 응답을 기다리고 있어.' : isSummary ? '이전 장 요약의 응답을 기다리고 있어.' : '이전 장면의 응답을 기다리고 있어.');
    }
    if (status.phase !== 'ready' && !(canTarget && targetProvider && targetModel)) throw new Error('게임 설정에서 모델과 API 키를 먼저 등록해 줘.');
    const sceneLimit = effectiveSceneLimit(extendedMemory === true);
    if (typeof system !== 'string' || !system.trim() || system.length > SYSTEM_LIMIT ||
        typeof prompt !== 'string' || !prompt.trim() || system.length + prompt.length > sceneLimit ||
        !validRoleEffort(effort)) throw new Error('모델 요청의 형식이나 길이를 확인해 줘.');
    const {provider:expectedProvider,model:expectedModel} = status;
    const payload = {
      system, prompt,
      ...(extendedMemory === true ? {extendedMemory: true} : {}),
      ...(typeof effort === 'string' && effort && effort !== 'model' ? {effort} : {}),
      ...(isLetter ? {useGuide: Boolean(useGuide)} : {}),
      ...(canTarget && targetProvider && targetModel
        ? {targetProvider, targetModel}
        : {expectedProvider, expectedModel}),
    };
    const controller = new AbortController();
    const stop = () => controller.abort(isLetter ? 'cancel-letter' : isSummary ? 'cancel-summary' : 'cancel-guide');
    if (signal?.aborted) throw Object.assign(new Error(isLetter ? '편지 요청을 중단했어. 봉투는 닫힌 채 남았어.' : isSummary ? '장 요약 요청을 중단했어.' : '캐릭터 가이드 요청을 중단했어.'),{code:'cancelled'});
    signal?.addEventListener('abort',stop,{once:true});
    generations.set(path,controller);
    try {
      onStart?.();
      const result = await request(path,'POST',payload,190000,controller,onTelemetry,onStage,onDelta);
      if (typeof result.text !== 'string' || !result.text.trim() || result.text.length > 16000 ||
          typeof result.provider !== 'string' || !result.provider || typeof result.model !== 'string' || !result.model) {
        throw new Error(guide ? '모델이 캐릭터 가이드를 완성하지 못했어. 같은 답변으로 다시 시도해 줘.'
          : isLetter ? '모델이 편지를 끝까지 완성하지 못했어. 봉투는 닫힌 채 남았으니 다시 뜯거나 기본 서술로 읽어 줘.'
          : isSummary ? '모델이 장 요약을 끝까지 완성하지 못했어. 잠시 후 다시 시도할 수 있어.'
          : '모델이 완성된 장면을 보내지 못했어. 같은 장면을 다시 받을 수 있어.');
      }
      return {text:result.text.trim(),provider:result.provider,model:result.model,
        ...(onTelemetry && result.telemetry ? {telemetry:result.telemetry} : {})};
    } catch (error) {
      if (error.code === 'model_changed' || error.status === 409) {
        // A settings refresh is free. Generation is retried only at the player's request.
        await getSettings().catch(() => {});
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort',stop);
      generations.delete(path);
    }
  }

  async function runGeneration(path, input, options = {}) {
    const method = path === 'guide' ? 'guide' : path === 'letter' ? 'letter' : path === 'summary' ? 'summary' : 'generate';
    const sendGeneration = settings => local
      ? local[method](input,settings)
      : generate(path,input,settings);
    if (!history) return sendGeneration(options);
    const context = options.context || {};
    const streaming=path==='scene' && typeof options.onDelta==='function';
    const now=options.timing?.now ?? (()=>performance.now());
    const startedAt=now();
    let attempt;
    const modelMeta = (path === 'letter' || path === 'summary') && input?.targetProvider && input?.targetModel
      ? {provider: input.targetProvider, model: input.targetModel}
      : status;
    const start = () => {
      if (attempt) return;
      attempt ??= history.begin({
        kind:path === 'guide' && context.kind === 'ooc' ? 'ooc' : path !== 'scene' ? path : context.kind === 'opening' ? 'opening' : 'scene',
        turn:context.turn, playerName:context.playerName,
        ...(path==='scene' ? {streaming} : {}),
      },input,modelMeta);
      options.timing?.subscribe(value=>attempt.updateTiming(value));
    };
    try {
      const result = await sendGeneration({...options, onStart:start,
        ...(streaming ? {onDelta(text,meta) {
          try { attempt?.observeDelta?.(text,now()-startedAt,meta); }
          finally { options.onDelta(text); }
        }} : {}), onTelemetry(frame) {
        start();
        attempt.observe(frame);
        options.onTelemetry?.(frame);
      }});
      if (result.telemetry) attempt?.observe(result.telemetry);
      attempt?.finish('received');
      return {text:result.text,provider:result.provider,model:result.model};
    } catch (error) {
      if (error?.telemetry) attempt?.observe(error.telemetry);
      if (error?.code==='incomplete_scene' && outputWasTruncated(error.telemetry?.stopReason)) {
        error.code='output_truncated';
        error.message=providerErrorMessage(error.code);
      }
      attempt?.finish(error?.code === 'cancelled' || options.signal?.aborted ? 'interrupted' : 'failed',error);
      throw error;
    }
  }

  return {
    get status() { return status; },
    getSettings,
    saveSettings:({provider,model,key}) => local ? local.saveSettings({provider,model,key}) : edit('settings','PUT',{provider,model,...(key ? {key} : {})}),
    saveKey:(provider,key) => local ? local.saveKey(provider,key) : edit('keys','PUT',{provider,key}),
    deleteKey:provider => local ? local.deleteKey(provider) : edit('keys','DELETE',{provider}),
    registerModel:(provider,model) => local ? local.registerModel(provider,model) : edit('registered','PUT',{provider,model}),
    removeModel:(provider,model) => local ? local.removeModel(provider,model) : edit('registered','DELETE',{provider,model}),
    selectModel:(provider,model) => local ? local.selectModel(provider,model) : edit('selection','PUT',{provider,model}),
    setModelEffort:(provider,model,effort) => local ? local.setModelEffort(provider,model,effort) : edit('effort','PUT',{provider,model,effort}),
    saveInstructions:text => local ? local.saveInstructions(text) : edit('instructions','PUT',{text}),
    async listModels({provider,key}) {
      if (local) return local.listModels({provider,key});
      const data = await request('models','POST',{provider,...(key ? {key} : {})},30000);
      if (!Array.isArray(data.models)) throw new Error('모델 목록을 읽을 수 없어.');
      return data.models;
    },
    cancelGeneration(reason = 'user-cancel') {
      if (local) return local.cancelGeneration(reason);
      let cancelled = false;
      for (const controller of generations.values()) {
        if (!controller.signal.aborted) {
          controller.abort(reason);
          cancelled = true;
        }
      }
      return cancelled;
    },
    generate:(input,options) => runGeneration('scene',input,options),
    guide:(input,options) => runGeneration('guide',input,options),
    letter:(input,options) => runGeneration('letter',input,options),
    summary:(input,options) => runGeneration('summary',input,options),
  };
}
