// 종루 소식 XP 장부. character-progression.js가 다른 소식 모듈을 끌어오지 않도록 따로 둔다.
// 단계 25, 근거 길마다 25, 결말은 영수증에 적힌 몫(옛 영수증은 100). 같은 단계 · 같은 길 · 같은 결말은 한 번만 센다.
import {WORLD_EVENT_RULES} from './world-event-data.js';

export const WORLD_EVENT_EVIDENCE_XP = 25;
export const WORLD_EVENT_LATE_XP = Math.floor(WORLD_EVENT_RULES.resolveXp / 2);
export const WORLD_EVENT_NOMINATED_XP = 25;

export function worldEventXp(log = []) {
  const stages = new Set();
  const evidence = new Set();
  const ends = new Map();
  for (const line of log) {
    const entry = line?.role === 'system' && line.worldEvent;
    if (!entry || typeof entry.id !== 'string') continue;
    if (entry.action === 'stage') {
      stages.add(entry.id + ':' + entry.stage);
      if (entry.resolved) ends.set(entry.id, Number.isSafeInteger(entry.xp) && entry.xp >= 0 && entry.xp <= 150 ? entry.xp : WORLD_EVENT_RULES.resolveXp);
    } else if (entry.action === 'evidence' && typeof entry.route === 'string' && entry.route.length <= 20) evidence.add(entry.id + ':' + entry.route);
    else if (entry.action === 'accept' && entry.foresight === true) evidence.add(entry.id + ':foresight');
  }
  let total = WORLD_EVENT_RULES.stageXp * stages.size + WORLD_EVENT_EVIDENCE_XP * evidence.size;
  for (const xp of ends.values()) total += xp;
  return total;
}
