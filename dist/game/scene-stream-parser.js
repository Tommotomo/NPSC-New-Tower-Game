// Incremental streaming parser for NPSC scene JSON responses.
// Extracts live narration/dialogue entries from the top-level `scene` array (or
// legacy `gm` string) as SSE chunks arrive, without ever mutating game state.

const WORD_BOUNDARY = /^([\s\S]*[\s,.;:!?…—–~)}\]”’"'」』》〉])/u;
const SENTENCE_BOUNDARY = /^([\s\S]*(?:[.!?…]["”’'」』)\]]*(?=\s)|\n))/u;

export function projectStreamText(text, unit = 'token', done = false) {
  const value = String(text ?? '');
  if (!value) return '';
  if (done || unit === 'token') return value;
  if (unit === 'word') {
    const match = WORD_BOUNDARY.exec(value);
    return match ? match[1] : '';
  }
  if (unit === 'sentence') {
    const match = SENTENCE_BOUNDARY.exec(value);
    return match ? match[1] : '';
  }
  return value;
}

const SIMPLE_ESCAPES = {
  '"': '"',
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

export function createSceneStreamParser() {
  const stack = [];
  const items = [];
  let started = false;
  let inString = false;
  let escaped = false;
  let unicodeBuf = null;
  let strRole = 'ignore'; // 'key' | 'scene-field' | 'legacy-gm' | 'ignore'
  let keyBuf = '';
  let strTarget = null;
  let legacyItem = null;
  let sceneClosed = false;

  function appendStringChar(ch) {
    if (strRole === 'key') {
      keyBuf += ch;
    } else if (strRole === 'scene-field' && strTarget) {
      strTarget.item[strTarget.field] += ch;
    } else if (strRole === 'legacy-gm' && legacyItem) {
      legacyItem.gm += ch;
    }
  }

  function finishString() {
    const top = stack.at(-1);
    if (strRole === 'key' && top?.type === 'object') {
      top.key = keyBuf;
      top.expect = 'colon';
    } else if (strRole === 'scene-field' && strTarget) {
      strTarget.item[strTarget.field + 'Done'] = true;
      if (top?.type === 'object') top.expect = 'comma';
    } else if (strRole === 'legacy-gm' && legacyItem) {
      legacyItem.gmDone = true;
      legacyItem.done = true;
      if (top?.type === 'object') top.expect = 'comma';
    } else if (top?.type === 'object' && top.expect === 'value') {
      top.expect = 'comma';
    }
    inString = false;
    escaped = false;
    unicodeBuf = null;
    strRole = 'ignore';
    keyBuf = '';
    strTarget = null;
  }

  function push(chunk) {
    if (typeof chunk !== 'string' || !chunk) return;
    for (let i = 0; i < chunk.length; i++) {
      const ch = chunk[i];

      if (!started) {
        if (ch === '{') {
          started = true;
          stack.push({type: 'object', expect: 'key', key: '', isRoot: true});
        }
        continue;
      }

      if (inString) {
        if (unicodeBuf !== null) {
          if (/^[0-9a-fA-F]$/.test(ch)) {
            unicodeBuf += ch;
            if (unicodeBuf.length === 4) {
              appendStringChar(String.fromCharCode(parseInt(unicodeBuf, 16)));
              unicodeBuf = null;
            }
          } else {
            unicodeBuf = null;
            if (ch === '"') finishString();
            else appendStringChar(ch);
          }
          continue;
        }
        if (escaped) {
          escaped = false;
          if (ch === 'u') {
            unicodeBuf = '';
          } else if (Object.hasOwn(SIMPLE_ESCAPES, ch)) {
            appendStringChar(SIMPLE_ESCAPES[ch]);
          } else {
            appendStringChar(ch);
          }
          continue;
        }
        if (ch === '\\') {
          escaped = true;
          continue;
        }
        if (ch === '"') {
          finishString();
          continue;
        }
        appendStringChar(ch);
        continue;
      }

      if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') continue;

      const top = stack.at(-1);
      if (!top) continue;

      if (ch === '"') {
        inString = true;
        escaped = false;
        unicodeBuf = null;
        if (top.type === 'object' && top.expect === 'key') {
          strRole = 'key';
          keyBuf = '';
        } else if (top.type === 'object' && top.expect === 'value') {
          if (top.isSceneItem && (top.key === 'gm' || top.key === 'speaker' || top.key === 'text')) {
            const field = top.key;
            top.item['has' + field[0].toUpperCase() + field.slice(1)] = true;
            strRole = 'scene-field';
            strTarget = {item: top.item, field};
          } else if (top.isRoot && top.key === 'gm' && items.length === 0) {
            legacyItem = {gm: '', gmDone: false, done: false};
            strRole = 'legacy-gm';
          } else {
            strRole = 'ignore';
          }
        } else {
          strRole = 'ignore';
        }
        continue;
      }

      if (ch === ':') {
        if (top.type === 'object' && top.expect === 'colon') top.expect = 'value';
        continue;
      }

      if (ch === ',') {
        if (top.type === 'object') {
          top.expect = 'key';
          top.key = '';
        }
        continue;
      }

      if (ch === '{') {
        if (top.type === 'array' && top.isSceneArray) {
          const item = {
            gm: '', speaker: '', text: '',
            hasGm: false, hasSpeaker: false, hasText: false,
            gmDone: false, speakerDone: false, textDone: false,
            done: false,
          };
          items.push(item);
          stack.push({type: 'object', expect: 'key', key: '', isSceneItem: true, item});
        } else {
          if (top.type === 'object' && top.expect === 'value') top.expect = 'comma';
          stack.push({type: 'object', expect: 'key', key: ''});
        }
        continue;
      }

      if (ch === '[') {
        const isSceneArray = Boolean(top.type === 'object' && top.isRoot && top.expect === 'value' && top.key === 'scene');
        if (top.type === 'object' && top.expect === 'value') top.expect = 'comma';
        stack.push({type: 'array', isSceneArray});
        continue;
      }

      if (ch === '}') {
        const popped = stack.pop();
        if (popped?.isSceneItem) popped.item.done = true;
        continue;
      }

      if (ch === ']') {
        const popped = stack.pop();
        if (popped?.isSceneArray) sceneClosed = true;
        continue;
      }
    }
  }

  function snapshot({unit = 'token', finished = false} = {}) {
    const out = [];
    const source = items.length ? items : (legacyItem ? [{
      gm: legacyItem.gm, speaker: '', text: '',
      hasGm: true, hasSpeaker: false, hasText: false,
      gmDone: legacyItem.gmDone, speakerDone: false, textDone: false,
      done: legacyItem.done,
    }] : []);

    for (const item of source) {
      const done = Boolean(finished || item.done);
      if (item.hasGm) {
        const visible = projectStreamText(item.gm, unit, Boolean(done || item.gmDone));
        if (visible.trim()) out.push({role: 'gm', text: visible, done: Boolean(done || item.gmDone)});
        continue;
      }
      if (item.hasText) {
        const textDone = Boolean(done || item.textDone);
        const visible = projectStreamText(item.text, unit, textDone);
        if (!visible.trim()) continue;
        if (item.hasSpeaker && (item.speakerDone || done)) {
          const speaker = item.speaker.trim();
          if (speaker) {
            out.push({role: 'companion', speaker, text: visible, done: textDone});
          } else {
            out.push({role: 'gm', text: visible, done: textDone});
          }
        } else if (!item.hasSpeaker && done) {
          out.push({role: 'gm', text: visible, done: true});
        } else {
          out.push({role: 'gm', text: visible, pendingSpeaker: true, done: textDone});
        }
      }
    }

    return {
      entries: out,
      sceneClosed: Boolean(finished || sceneClosed),
    };
  }

  return {push, snapshot, get sceneClosed(){return sceneClosed;}};
}
