// 바깥 마을 던전의 저장 모양과 기록 읽기만 다루는 가벼운 모듈.
// 저장 검증(field-kit)과 XP 계산(character-progression)이 쓰므로 원고 표 말고는 다른 게임 모듈을 불러오지 않는다.
// 행동과 장면은 outer-dungeons.js에 있다.
//
// 저장: field.outerDungeons = {version:1, [던전]: {inside, room, rule, max, base, borrowed, debt, credit, entered, gathered}}
//   inside   지금 그 던전 안에 있는가
//   room     지금 선 방 번호
//   rule     고유 규칙 게이지(숨) 현재 값, max는 이번 입장의 최대 값
//   base     이번 입장에 고정한 기준 층(등반자 레벨 − 5, 최소 1). 세기는 마을로 나올 때까지 바뀌지 않는다
//   borrowed 이번 입장에 방마다 빌린 공기주머니 수
//   debt     갚지 않고 나와 비어 있는 주머니 수(방마다). 그 방에서 채워 걸면 사라진다
//   credit   다 갚고 나온 덤(다음 입장 숨 +1)
//   entered  들어간 횟수
//   gathered 방마다 마지막으로 채집한 모험 날짜
// 살핀 방 · 주인 · 끝자리처럼 한 번뿐인 일은 일지 영수증(odRoom · odBoss · odEnd)에서 다시 계산한다.
import {OUTER_DUNGEONS,outerDungeonById} from './outer-dungeon-data.js';
import {adventureDay} from './world-clock.js';

export const OUTER_DUNGEON_LOOK_XP = 25;
export const OUTER_DUNGEON_MAX_BASE = 200;

const whole = n => Number.isSafeInteger(n) && n >= 0;
const record = x => !!x && typeof x === 'object' && !Array.isArray(x);

export function initialDungeonRecord() {
  return {inside:false, room:0, rule:0, max:0, base:0, borrowed:{}, debt:{}, credit:0, entered:0, gathered:{}};
}

export const bagRooms = dungeon => dungeon.rooms.filter(room => room.bags > 0);

function validBagLedger(ledger, dungeon) {
  if (!record(ledger)) return false;
  for (const [key,count] of Object.entries(ledger)) {
    const room = dungeon.rooms[Number(key)];
    if (!room || String(room.index) !== key || !(room.bags > 0) || !Number.isSafeInteger(count) || count < 1 || count > room.bags) return false;
  }
  return true;
}

function validRun(run, dungeon) {
  if (!record(run) || typeof run.inside !== 'boolean') return false;
  const rule = dungeon.rule;
  if (!whole(run.room) || run.room >= dungeon.rooms.length) return false;
  if (!whole(run.max) || run.max > rule.max + rule.creditGain || !whole(run.rule) || run.rule > Math.max(run.max, 0)) return false;
  if (!whole(run.base) || run.base > OUTER_DUNGEON_MAX_BASE) return false;
  if (!whole(run.entered) || !(run.credit === 0 || run.credit === rule.creditGain)) return false;
  if (!validBagLedger(run.borrowed, dungeon) || !validBagLedger(run.debt, dungeon)) return false;
  for (const room of bagRooms(dungeon)) {
    if ((run.borrowed[room.index] || 0) + (run.debt[room.index] || 0) > room.bags) return false;
  }
  if (!record(run.gathered)) return false;
  for (const [key,day] of Object.entries(run.gathered)) {
    const room = dungeon.rooms[Number(key)];
    if (!room || String(room.index) !== key || !room.gather || !whole(day)) return false;
  }
  if (run.routes !== undefined && (!record(run.routes) || !Object.entries(run.routes).every(([key,route]) =>
    dungeon.links.some(link=>String(link.to)===key && link.route===route && typeof route==='string')))) return false;
  if (run.anchors !== undefined && (!['knot','steam','mana','canal'].includes(rule.id) || !record(run.anchors) ||
      !Object.entries(run.anchors).every(([key,value])=>{
        const room=dungeon.rooms[Number(key)];
        return room && String(room.index)===key && value===true &&
          (rule.id==='knot' || (rule.id==='steam' && Boolean(room.steam || room.steamRoute)) ||
            (rule.id==='mana' && room.sporePath===true) || (rule.id==='canal' && room.clockwork===true));
      }))) return false;
  if (run.sporePaths!==undefined && (rule.id!=='mana' || !record(run.sporePaths) ||
      !Object.entries(run.sporePaths).every(([key,day])=>dungeon.rooms[Number(key)]?.sporePath &&
        String(Number(key))===key && Number.isSafeInteger(day)))) return false;
  if (run.archiveWet!==undefined && (rule.id!=='damp' || !run.inside || run.room!==0 || run.archiveWet!==true)) return false;
  if (rule.id==='roots' && run.inside) {
    const cuts=run.rootCuts ?? [];
    if (!Array.isArray(cuts) || cuts.length!==run.rule || new Set(cuts).size!==cuts.length ||
        !cuts.every(edge=>dungeon.links.some(link=>link.rooted && link.from+':'+link.to===edge))) return false;
  } else if (run.rootCuts!==undefined) return false;
  if (rule.id==='keys' && run.inside) {
    if (!whole(run.notaryRoom) || !dungeon.rooms[run.notaryRoom]) return false;
  } else if (run.notaryRoom!==undefined) return false;
  if (run.combat !== undefined) {
    const {site,day,hp,rules} = run.combat || {};
    const boss = site === dungeon.id+'.boss' && run.room === dungeon.boss.room;
    const foe = dungeon.foes.some(entry => site === dungeon.id+'.'+entry.id && run.room === entry.room);
    if (!run.inside || !whole(hp) || hp === 0 || !record(rules) ||
        !(boss && day === undefined || foe && whole(day))) return false;
  }
  if (run.inside) return run.entered > 0 && run.base >= 1 && run.max >= rule.max;
  return true;
}

// 모양만 본다. 장소 · 구역과 어긋난 「안에 있음」은 insideOuterDungeon이 밖으로 읽으므로 저장을 막지 않는다.
export function validOuterDungeons(book) {
  if (book === undefined) return true;
  if (!record(book) || book.version !== 1) return false;
  for (const [key,run] of Object.entries(book)) {
    if (key === 'version') continue;
    const dungeon = outerDungeonById.get(key);
    if (!dungeon || !validRun(run, dungeon)) return false;
  }
  return true;
}

export function dungeonRecord(state, id) {
  return state?.field?.outerDungeons?.[id] || null;
}

// 지금 들어가 있는 던전. 그 던전의 마을 · 입구 구역에 서 있을 때만 안으로 본다.
// 다른 곳으로 옮겨진 기록(철수 · 항해 · 되돌리기)은 밖으로 읽고, 다음에 들어갈 때 빌린 주머니를 빚으로 넘긴다.
export function insideOuterDungeon(state) {
  const book = state?.field?.outerDungeons;
  if (!book) return null;
  for (const dungeon of OUTER_DUNGEONS) {
    const run = book[dungeon.id];
    if (run?.inside && state.place === dungeon.town && state.tower?.district === dungeon.gate) {
      return {dungeon, run, room:dungeon.rooms[run.room]};
    }
  }
  return null;
}

// The room and its monster must agree even when an older save was moved elsewhere.
export function outerCombatSite(state) {
  const inside = insideOuterDungeon(state);
  const combat = inside?.run.combat;
  if (!combat) return null;
  const {dungeon,run,room} = inside;
  const boss = combat.site === dungeon.id+'.boss';
  const enemy = boss ? dungeon.boss : dungeon.foes.find(foe => combat.site === dungeon.id+'.'+foe.id);
  return enemy?.room === room.index ? {...inside,combat,enemy,boss} : null;
}

export function foeReceipt(state, site, day, how) {
  return state.log?.some(line => line.role === 'system' && line.odFoe?.site === site &&
    line.odFoe.day === day && how.includes(line.odFoe.how));
}

export function bossHpRatio(state, id) {
  const line = state.log?.findLast(row => row.role === 'system' && (
    row.odBoss?.d === id && row.odBoss.how === 'retreat' || row.odTimeExit?.d === id && row.odTimeExit.retreat));
  const previous = line?.odTimeExit?.retreat ?? line?.odBoss;
  return previous && whole(previous.hp) && previous.hp > 0 && whole(previous.maxHp) && previous.maxHp >= previous.hp
    ? previous.hp / previous.maxHp : 1;
}

const receiptLines = state => (state?.log || []).filter(line => line?.role === 'system' && (line.odRoom || line.odBoss || line.odEnd));

// 한 번이라도 살핀 방. 처음 살핀 방마다 25 XP.
export function lookedRooms(state, id) {
  const rooms = new Set();
  for (const line of receiptLines(state)) {
    if (line.odRoom?.d === id && line.odRoom.act === 'look' && whole(line.odRoom.room)) rooms.add(line.odRoom.room);
  }
  return rooms;
}

export function outerDungeonLookCount(state) {
  const seen = new Set();
  for (const line of receiptLines(state)) {
    const receipt = line.odRoom;
    if (receipt?.act === 'look' && outerDungeonById.get(receipt.d)?.rooms[receipt.room]) seen.add(receipt.d+':'+receipt.room);
  }
  return seen.size;
}

// 한 번이라도 발을 들인 방. 방 지도에서 지나온 방을 드러낸다.
export function reachedRooms(state, id) {
  const rooms = new Set();
  for (const line of receiptLines(state)) {
    const receipt = line.odRoom;
    if (receipt?.d !== id || !['enter','move','surface'].includes(receipt.act) || !whole(receipt.room)) continue;
    rooms.add(receipt.room);
    // 숨이 다해 떠오른 방도 발을 들인 방이다.
    if (receipt.act === 'surface' && whole(receipt.from)) rooms.add(receipt.from);
  }
  return rooms;
}

// 주인을 넘긴 기록(대응 · 격파). 주인은 한 번뿐이다.
export function bossSettled(state, id) {
  return receiptLines(state).some(line => line.odBoss?.d === id && ['answer','defeat'].includes(line.odBoss.how));
}

export function endReached(state, id) {
  return receiptLines(state).some(line => line.odEnd?.d === id);
}

export function outerDungeonBossReward(state, id) {
  return state.log?.find(line => line.role === 'system' && line.odReward?.d === id)?.odReward ?? null;
}

export function outerDungeonBossXp(state) {
  return OUTER_DUNGEONS.reduce((total, dungeon) => {
    const xp = outerDungeonBossReward(state, dungeon.id)?.xp;
    return whole(xp) && xp <= 3000 ? total + xp : total;
  }, 0);
}

// 단계 3 기록에는 보수 대신 공략 영수증만 있다. 공략 직전의 입장 깊이를 찾아 같은 보수를 준다.
export function outerDungeonBossClear(state, id) {
  const log = state.log || [];
  const index = log.findIndex(line => line.role === 'system' && line.odBoss?.d === id && ['answer','defeat'].includes(line.odBoss.how));
  if (index < 0) return null;
  for (let at = index - 1; at >= 0; at--) {
    const line = log[at];
    const room = line.odRoom;
    if (line.role === 'system' && room?.d === id && room.act === 'enter' &&
        whole(room.base) && room.base >= 1 && room.base <= OUTER_DUNGEON_MAX_BASE) {
      return {base:room.base,how:log[index].odBoss.how};
    }
  }
  return {base:dungeonRecord(state,id)?.base || 1,how:log[index].odBoss.how};
}

export function outerDungeonItemFound(state, id, item) {
  return Boolean(state.log?.some(line => line.role === 'system' && line.odRoom?.d === id &&
    line.odRoom.act === 'loot' && line.odRoom.item === item));
}

export function outerDungeonKeepsakeGiven(state, id) {
  return Boolean(state.log?.some(line => line.role === 'system' && line.odKeepsake?.d === id));
}

export function outerDungeonDecision(state,dungeon) {
  if (!dungeon.end.choices) return null;
  const row=state.log?.find(line=>line.role==='system' && line.odDecision?.d===dungeon.id);
  return dungeon.end.choices?.find(choice=>choice.id===row?.odDecision.id) ?? null;
}

export function outerDungeonChronicle(state) {
  return OUTER_DUNGEONS.flatMap(dungeon => {
    const line = state.log?.find(row => row.role === 'system' && row.odEnd?.d === dungeon.id);
    if (!line) return [];
    const decision=outerDungeonDecision(state,dungeon);
    return [{id:dungeon.id,name:dungeon.fullName,text:[dungeon.end.chronicle,decision?.chronicle].filter(Boolean).join(' '),turn:line.turn}];
  });
}

export function dungeonDeedsFromReceipt(line) {
  const {odBoss,odEnd,odRoom} = line;
  const id = odBoss?.d ?? odEnd?.d ?? odRoom?.d;
  const dungeon = outerDungeonById.get(id);
  if (!dungeon || line.place !== dungeon.town) return [];
  const kinds = [];
  if (['answer','defeat'].includes(odBoss?.how)) kinds.push('boss');
  if (odEnd?.d === id) kinds.push('end');
  if (odRoom?.act === 'leave' && odRoom.repaid && odRoom.owed > 0) kinds.push('repay');
  return kinds.map(kind => ({key:id+':'+kind,kind:'dungeon',label:dungeon.deeds[kind]}));
}

export function outerDungeonAftermathActive(state,dungeon) {
  const end=receiptLines(state).find(line=>line.odEnd?.d===dungeon.id)?.odEnd;
  if (!end) return false;
  const duration=dungeon.hospitality?.days;
  if (duration==null) return true;
  const day=adventureDay(state.clock);
  return Number.isInteger(end.day) && day>=end.day && day<end.day+duration;
}

export function outerDungeonWelcome(state,district) {
  const dungeon = OUTER_DUNGEONS.find(entry => entry.hospitality?.district === district);
  if (!dungeon || state.place !== dungeon.town) return '';
  if (dungeon.hospitality.armedWelcome) {
    const entry=state.log?.findLast(line=>line.role==='system' && line.odRoom?.d===dungeon.id && line.odRoom.act==='enter');
    if (!entry) return '';
    return entry.odRoom.approach==='sharp' ? dungeon.hospitality.armedWelcome : dungeon.hospitality.unarmedWelcome;
  }
  const repaid = state.log?.some(line => line.role === 'system' && line.place === dungeon.town &&
    line.odRoom?.d === dungeon.id && line.odRoom.act === 'leave' && line.odRoom.repaid && line.odRoom.owed > 0);
  const ended = dungeon.hospitality.earned === 'end' && outerDungeonAftermathActive(state,dungeon);
  return repaid || ended ? dungeon.hospitality.welcome : '';
}
