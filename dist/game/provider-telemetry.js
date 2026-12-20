import {readPromptText,readSystemText} from './prompt-cache.js';

const count=value=>Number.isSafeInteger(value) && value>=0 ? value : null;
const blank=()=>({input:null,output:null,total:null});
const sum=(a,b)=>a===null || b===null ? null : count(a+b);
const withOptional=(primary,...others)=>others.reduce((n,value)=>sum(n,value==null ? 0 : count(value)),count(primary));

// No upstream error text, free-form stop sequences, or arbitrary model strings.
const knownStops=new Set(['end_turn','stop','stop_sequence','max_tokens','length','refusal',
  'safety','content_filter','recitation','max_output_tokens','model_context_window_exceeded']);
export function safeStopReason(value) {
  const reason=typeof value==='string' ? value.toLowerCase() : '';
  return knownStops.has(reason) ? reason : undefined;
}

export const outputWasTruncated=reason=>['max_tokens','max_output_tokens','length'].includes(safeStopReason(reason));

const usageFields={
  anthropic:['input_tokens','output_tokens','cache_creation_input_tokens','cache_read_input_tokens'],
  gemini:['promptTokenCount','toolUsePromptTokenCount','cachedContentTokenCount','candidatesTokenCount','thoughtsTokenCount','totalTokenCount'],
  openai:['prompt_tokens','completion_tokens','total_tokens'],
};

function usageCounts(provider,usage) {
  let input, output, total, cacheRead = null, cacheWrite = null;
  if (provider==='anthropic') {
    // Claude excludes both cache buckets from input_tokens. Its message_delta is cumulative.
    input=withOptional(usage.input_tokens,usage.cache_creation_input_tokens,usage.cache_read_input_tokens);
    output=count(usage.output_tokens);
    cacheRead=count(usage.cache_read_input_tokens);
    cacheWrite=count(usage.cache_creation_input_tokens);
  } else if (provider==='gemini') {
    input=withOptional(usage.promptTokenCount,usage.toolUsePromptTokenCount);
    output=withOptional(usage.candidatesTokenCount,usage.thoughtsTokenCount);
    total=count(usage.totalTokenCount);
    cacheRead=count(usage.cachedContentTokenCount);
  } else {
    // Cache and reasoning details already form part of the OpenAI/OpenRouter totals.
    input=count(usage.prompt_tokens);
    output=count(usage.completion_tokens);
    total=count(usage.total_tokens);
    cacheRead=count(usage.cached_tokens);
    cacheWrite=count(usage.cache_write_tokens);
  }
  return {
    input, output, total:total ?? sum(input,output),
    ...(cacheRead !== null ? {cacheRead} : {}),
    ...(cacheWrite !== null ? {cacheWrite} : {}),
  };
}

// Only the allowlisted generation fields and numerical usage leave the transport.
// The observer is optional. An unavailable diagnostics panel cannot interrupt a generation.
export function observeGeneration(onTelemetry,credential) {
  if (typeof onTelemetry!=='function') return null;
  let latest=null;
  const claudeInput={};
  function publish(next) {
    latest=Object.freeze({...next,usage:Object.freeze(next.usage)});
    try { onTelemetry(latest); } catch { /* Generation continues independently of the observer. */ }
  }
  return {
    get latest() { return latest; },
    sent(provider,model,body,mode,effort='') {
      const gemini=provider==='gemini';
      publish({phase:'sent',provider,model:gemini ? model.replace(/^models\//,'') : body.model,
        system:readSystemText(body,provider),
        prompt:readPromptText(body,provider),
        maxOutput:gemini ? body.generationConfig.maxOutputTokens : body.max_completion_tokens ?? body.max_tokens,
        ...(effort ? {effort} : {}),
        ...(mode==='plain' ? {plainFormat:true,schemaRetried:latest!==null} : {}),
        usage:blank(),usageFinal:false});
    },
    receive(packet,{complete=false}={}) {
      if (!latest || !packet || typeof packet!=='object') return;
      const {provider}=latest;
      // Stop and usage often arrive in different SSE events. Carry the reason
      // into the terminal receipt even when there is no usage event at all.
      const stopReason=safeStopReason(provider==='anthropic' ? packet.delta?.stop_reason ?? packet.stop_reason :
        provider==='gemini' ? packet.candidates?.[0]?.finishReason : packet.choices?.[0]?.finish_reason);
      if (stopReason) latest=Object.freeze({...latest,stopReason});
      const reported=provider==='gemini' ? packet.modelVersion : packet.message?.model ?? packet.model;
      const responseModel=typeof reported==='string' && /^[A-Za-z0-9_./:-]{1,160}$/.test(reported) &&
        !(credential && reported.includes(credential.trim())) ? reported : latest.responseModel;
      const raw=provider==='gemini' ? packet.usageMetadata : packet.message?.usage ?? packet.usage;
      if (!raw && responseModel===latest.responseModel) return;
      const fields=(usageFields[provider] || usageFields.openai).filter(field=>count(raw?.[field])!==null);
      const counters=Object.fromEntries(fields.map(field=>[field,raw[field]]));
      if (provider!=='anthropic' && provider!=='gemini' && raw?.prompt_tokens_details && typeof raw.prompt_tokens_details==='object') {
        const cached=count(raw.prompt_tokens_details.cached_tokens);
        const written=count(raw.prompt_tokens_details.cache_write_tokens);
        if (cached!==null) counters.cached_tokens=cached;
        if (written!==null) counters.cache_write_tokens=written;
      }
      if (provider==='anthropic') {
        // The final delta generally omits the already-settled input reported at message_start.
        for (const field of fields) if (field!=='output_tokens') claudeInput[field]=raw[field];
        Object.assign(counters,claudeInput);
      }
      const hasCounts = fields.length > 0 || Object.keys(counters).length > 0;
      const usage=hasCounts ? usageCounts(provider,counters) : latest.usage;
      const finished=complete || packet.delta?.stop_reason || packet.candidates?.[0]?.finishReason || packet.promptFeedback?.blockReason ||
        Array.isArray(packet.choices) && (!packet.choices.length || packet.choices[0]?.finish_reason);
      const usageFinal=latest.usageFinal || Boolean(hasCounts && finished);
      if (!hasCounts && responseModel!==latest.responseModel) {
        latest=Object.freeze({...latest,responseModel});
        return;
      }
      if (usageFinal===latest.usageFinal && responseModel===latest.responseModel &&
          ['input','output','total','cacheRead','cacheWrite'].every(key=>(usage[key] ?? null)===(latest.usage[key] ?? null))) return;
      publish({...latest,phase:'usage',usage,usageFinal,...(responseModel ? {responseModel} : {})});
    },
  };
}
