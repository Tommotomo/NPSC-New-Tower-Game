// Share expensive derived data across one render and, when the record is
// provably unchanged, across later renders of the same state object.
//
// Engine commands mutate states in place, so identity or revision alone can
// return stale results. A kept entry is reused only when its fingerprint
// matches: the same log entries (by identity) and the same serialized record
// apart from the log, turn checkpoints and typing-only UI fields. Comparing the
// fingerprint costs far less than recomputing fieldView, statusData or the
// affinity replay, which walk the whole chronicle.
let scope = null;
let kept = new WeakMap();
const MAX_VARIANTS = 8;
const MAX_VALUES = 64;
const variantPrefix = key => typeof key === 'string' && ['journal:','journal-search:','journal-mail:','archive:'].find(prefix=>key.startsWith(prefix));
function rememberValue(values,key,value) {
  values.delete(key);
  values.set(key,value);
  const prefix = variantPrefix(key);
  if (prefix) {
    const variants = [...values.keys()].filter(item=>typeof item === 'string' && item.startsWith(prefix));
    while (variants.length > MAX_VARIANTS) values.delete(variants.shift());
  }
  while (values.size > MAX_VALUES) values.delete(values.keys().next().value);
  return value;
}

// Typing and caret fields change on every keystroke and feed no derived view.
const VOLATILE_UI = new Set(['draft','cursorStart','cursorEnd']);
// Base64 portraits and cached letter bodies can reach hundreds of KB; keeping
// them out of JSON.stringify avoids copying them on every render while still
// catching any 1-character change via O(1) string equality.
const BIG_STRING_MIN = 512;

function fingerprint(state) {
  const {log,turnCheckpoints,ui,...rest} = state;
  const bigStrings = [];
  const replacer = (_key, value) => {
    if (typeof value === 'string') {
      if (value.length > BIG_STRING_MIN) {
        bigStrings.push(value);
        return '\u0001B' + (bigStrings.length - 1);
      }
      if (value.startsWith('\u0001')) return '\u0001S' + value;
    }
    return value;
  };
  let uiKey = '';
  if (ui && typeof ui === 'object') {
    const stable = {};
    for (const key of Object.keys(ui)) if (!VOLATILE_UI.has(key)) stable[key] = ui[key];
    uiKey = JSON.stringify(stable, replacer);
  }
  const print = JSON.stringify(rest, replacer) + '\u0000' + uiKey + '\u0000' + (Array.isArray(turnCheckpoints) ? turnCheckpoints.length : '-');
  return {print, bigStrings};
}

function sameBigStrings(prev, next) {
  if (!prev || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) if (prev[i] !== next[i]) return false;
  return true;
}

function sameLog(entry, log) {
  if (entry.logRef !== log) return false;
  if (!Array.isArray(log)) return true;
  const copy = entry.logCopy;
  if (copy.length !== log.length) return false;
  for (let i = log.length - 1; i >= 0; i--) if (copy[i] !== log[i]) return false;
  return true;
}

function valuesFor(state) {
  let snap;
  try { snap = fingerprint(state); } catch { return new Map(); }
  const log = state.log;
  const entry = kept.get(state);
  if (entry && sameLog(entry, log) && sameBigStrings(entry.bigStrings, snap.bigStrings) && entry.print === snap.print) return entry.values;
  const values = new Map();
  kept.set(state, {print: snap.print, bigStrings: snap.bigStrings, logRef:log, logCopy:Array.isArray(log) ? log.slice() : null, values});
  return values;
}

export function withDerivedCache(render) {
  if (scope) return render();
  scope = new WeakMap();
  let ok = false;
  try {
    const result = render();
    ok = true;
    return result;
  } finally {
    // Invalidate partial work on failure without keeping every temporary
    // preview state alive until the entire render completes.
    if (!ok) kept = new WeakMap();
    scope = null;
  }
}

export function derivedView(state, key, compute) {
  if (!scope || !state || typeof state !== 'object') return compute(state);
  let values = scope.get(state);
  if (!values) {
    values = valuesFor(state);
    scope.set(state, values);
  }
  return rememberValue(values,key,values.has(key) ? values.get(key) : compute(state));
}
