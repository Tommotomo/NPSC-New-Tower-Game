import {adventureDay,recordedTurnMinutes,validWorldClock,worldTime} from './world-clock.js';

const forbidden = new Set(['__proto__','constructor','prototype']);

// Apply just the clock portion of the turn checkpoint. The original clock and
// nested daily corrections belong to the live save, so copy before changing them.
function rewindClock(clock,undo) {
  let before=null;
  for (const [path,value] of undo) {
    if (!Array.isArray(path) || path[0]!=='clock' || !path.every(key=>typeof key==='string' && !forbidden.has(key))) continue;
    if (path.length===1) {
      if (!validWorldClock(value)) return null;
      before=structuredClone(value);
      continue;
    }
    before ??= structuredClone(clock);
    let target=before;
    for (const key of path.slice(1,-1)) {
      target=target && Object.hasOwn(target,key) && typeof target[key]==='object' ? target[key] : null;
    }
    if (!target) continue;
    const key=path.at(-1);
    if (Array.isArray(target)) {
      if (key==='length') {
        if (Number.isSafeInteger(value) && value>=0 && value<=target.length) target.length=value;
      } else if (/^(?:0|[1-9]\d*)$/u.test(key) && Number(key)<target.length && value!==undefined) {
        target[key]=structuredClone(value);
      }
    } else if (value===undefined) delete target[key];
    else target[key]=structuredClone(value);
  }
  return !before ? clock : validWorldClock(before) ? before : null;
}

function committedTurns(state) {
  const groups=[];
  for (const line of state.log || []) {
    if (!Number.isSafeInteger(line?.turn) || line.turn<0 || line.turn>state.turn) continue;
    let group=groups.at(-1);
    if (group?.turn!==line.turn) {
      group={turn:line.turn,lines:[],place:line.place};
      groups.push(group);
    }
    group.lines.push(line);
    if (line.role==='player') group.place=line.place;
  }
  return groups;
}

function historicalMinute(clock,afterCorrection) {
  const entries=clock.dailyClockCorrections || [];
  const elapsed=clock.elapsedMinutes;
  let low=0,high=entries.length;
  while (low<high) {
    const middle=Math.floor((low+high)/2);
    const correction=entries[middle];
    if (correction.elapsedMinutes<elapsed || afterCorrection && correction.elapsedMinutes===elapsed) low=middle+1;
    else high=middle;
  }
  const offset=low ? entries[low-1].offsetMinutes : 0;
  const time=worldTime({clock:{...clock,calendarOffsetMinutes:offset}});
  return time.hour*60+time.minute;
}

export function diaryTurnTimes(state,earliestDay=0) {
  const times=new Map();
  if (!validWorldClock(state?.clock)) return times;
  const groups=committedTurns(state);
  const checkpoints=new Map((state.turnCheckpoints || []).map(checkpoint=>[checkpoint.turn,checkpoint.undo]));
  let clock=state.clock;
  let cursor=state.turn;
  let exact=true;
  for (let index=groups.length-1;index>=0;index--) {
    const group=groups[index];
    // Exact checkpoints end at the first gap, including gaps with no logged scene.
    while (exact && cursor>group.turn) {
      const undo=checkpoints.get(cursor);
      const earlier=Array.isArray(undo) && rewindClock(clock,undo);
      if (!earlier) {exact=false;break;}
      clock=earlier;
      cursor--;
    }
    const day=adventureDay(clock);
    if (day<earliestDay) break;
    const undo=exact && cursor===group.turn ? checkpoints.get(cursor) : null;
    const previous=Array.isArray(undo) ? rewindClock(clock,undo) : null;
    const elapsed=clock.elapsedMinutes;
    const minutes=group.turn===0 ? 0 : recordedTurnMinutes(groups[index-1]?.place,group.lines);
    // A correction at the moment a scene ended belongs to later actions.
    // A zero-duration turn can already have begun with that correction active.
    const afterCorrection=previous ? previous.elapsedMinutes===elapsed &&
      previous.dailyClockCorrections?.at(-1)?.offsetMinutes===clock.dailyClockCorrections?.at(-1)?.offsetMinutes : minutes===0;
    times.set(group.turn,{day,minute:historicalMinute(clock,afterCorrection)});
    if (previous) clock=previous;
    else {
      clock={...clock,elapsedMinutes:Math.max(0,elapsed-minutes)};
      exact=false;
    }
    cursor=group.turn-1;
  }
  return times;
}
