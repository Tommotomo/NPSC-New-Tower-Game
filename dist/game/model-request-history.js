import {providerErrorMessage} from './provider-errors.js';
import {isKnownEffortLevel} from './model-effort.js';
import {cleanReplyTiming} from './reply-timing.js';
import {safeStopReason} from './provider-telemetry.js';
import {createSceneStreamParser} from './scene-stream-parser.js';

const storageKey = 'npsc:tower:model-requests:v1';
const limit = 12;
const encoder = new TextEncoder();

// A model-independent estimate of the two text fields, before provider framing.
export function estimateInputTokens(system, prompt) {
  return Math.ceil((encoder.encode(system).byteLength + encoder.encode(prompt).byteLength) / 3);
}

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function createModelRequestHistory({storage = () => globalThis.sessionStorage, onChange = () => {}} = {}) {
  let entries = [];
  try {
    const saved = JSON.parse(storage()?.getItem(storageKey) || '[]');
    entries = saved.slice(0, limit).filter(row => row && typeof row.id === 'string' &&
      typeof row.system === 'string' && typeof row.prompt === 'string');
    for (const row of entries) {
      if (row.status === 'pending') row.status = 'interrupted';
      if (row.timing) {
        row.timing=cleanReplyTiming(row.timing);
        if (row.timing && !row.timing.complete) row.timing.outcome='interrupted';
      }
    }
  } catch { /* A tab without storage still shows its requests in memory. */ }

  function changed() {
    try {
      storage()?.setItem(storageKey, JSON.stringify(entries));
    } catch {
      // If space is shared with a large game save, persist the newest requests that fit.
      for (let size = entries.length - 1; size >= 0; size--) {
        try {
          storage()?.setItem(storageKey, JSON.stringify(entries.slice(0, size)));
          break;
        } catch { /* Try a smaller history. */ }
      }
    }
    try { onChange(); } catch { /* Display updates cannot discard a paid response. */ }
  }

  function begin({turn, kind, playerName, streaming}, {system, prompt}, {provider, model}) {
    const row = {
      id:crypto.randomUUID(), kind, turn:count(turn), playerName:playerName || '',
      provider, model, status:'pending', system, prompt, confirmed:false,
      ...(typeof streaming==='boolean' ? {streaming} : {}),
      estimatedInput:estimateInputTokens(system, prompt), maxOutput:null, usage:null, usageFinal:false,
    };
    entries.unshift(row);
    entries.length = Math.min(entries.length, limit);
    changed();
    // Only inspect the prefix through the first readable scene text. Never
    // persist the response, and never count a heartbeat or a usage packet.
    let prefix=streaming ? createSceneStreamParser() : null;
    return {
      observeDelta(text,elapsed,meta) {
        if (!prefix || typeof text!=='string' || !text || !Number.isFinite(elapsed) || elapsed<0) return;
        if (meta?.buffered) {
          prefix=null;
          row.buffered=true;
          changed();
          return;
        }
        const first=row.firstDeltaMs==null;
        if (first) row.firstDeltaMs=Math.round(elapsed);
        prefix.push(text);
        if (prefix.snapshot().entries.length) {
          row.firstSceneMs=Math.round(elapsed);
          prefix=null;
        }
        if (first || !prefix) changed();
      },
      updateTiming(value) {
        const timing=cleanReplyTiming(value);
        if (timing) {row.timing=timing;changed();}
      },
      observe(frame) {
        if (typeof frame?.system !== 'string' || typeof frame.prompt !== 'string' ||
            typeof frame.provider !== 'string' || typeof frame.model !== 'string') return;
        const usage = frame.usage || {};
        const cacheRead = count(usage.cacheRead);
        const cacheWrite = count(usage.cacheWrite);
        const counts = {
          input:count(usage.input), output:count(usage.output), total:count(usage.total),
          ...(cacheRead !== null ? {cacheRead} : {}),
          ...(cacheWrite !== null ? {cacheWrite} : {}),
        };
        const hasUsage = Object.values(counts).some(value => value !== null);
        const usageFinal = hasUsage && frame.usageFinal === true;
        const stopReason=safeStopReason(frame.stopReason);
        const effort = isKnownEffortLevel(frame.effort) ? frame.effort : undefined;
        if (row.confirmed && row.system === frame.system && row.prompt === frame.prompt &&
            row.stopReason===stopReason && row.effort===effort && Boolean(row.plainFormat)===(frame.plainFormat===true) &&
            row.model === frame.model && row.provider === frame.provider && row.responseModel === frame.responseModel &&
            row.maxOutput === count(frame.maxOutput) && row.usageFinal === usageFinal &&
            ['input','output','total','cacheRead','cacheWrite'].every(key => (row.usage?.[key] ?? null) === (counts[key] ?? null))) return;
        if (row.system !== frame.system || row.prompt !== frame.prompt) {
          row.estimatedInput = estimateInputTokens(frame.system, frame.prompt);
        }
        row.confirmed = true;
        row.system = frame.system;
        row.prompt = frame.prompt;
        row.provider = frame.provider;
        row.model = frame.model;
        if (typeof frame.responseModel === 'string') row.responseModel = frame.responseModel;
        row.maxOutput = count(frame.maxOutput);
        if (effort) row.effort = effort;
        if (stopReason) row.stopReason=stopReason;
        if (frame.plainFormat===true) {
          row.plainFormat=true;
          row.schemaRetried=frame.schemaRetried===true;
        }
        if (hasUsage) {
          row.usage = counts;
          row.usageFinal = usageFinal;
        }
        changed();
      },
      finish(status,error) {
        prefix=null;
        row.status = status;
        // Persist only a known diagnostic code, never an upstream error body or key.
        if (status==='failed' && providerErrorMessage(error?.code)) row.failureCode=error.code;
        else delete row.failureCode;
        changed();
      },
    };
  }
  function pruneFromTurn(turn, playerName = '') {
    if (!Number.isSafeInteger(turn) || turn < 1) return false;
    const before = entries.length;
    entries = entries.filter(row => {
      if (row.turn === null || row.turn < turn) return true;
      if (playerName && row.playerName && row.playerName !== playerName) return true;
      return false;
    });
    if (entries.length !== before) {
      changed();
      return true;
    }
    return false;
  }

  function snapshot() {
    return structuredClone(entries);
  }

  function restore(saved) {
    if (!Array.isArray(saved)) return;
    entries = structuredClone(saved).slice(0, limit);
    changed();
  }

  return {begin, list:() => entries.slice(), pruneFromTurn, snapshot, restore};
}
