import {listPartyNames,resolveSpeakerAlias,validPartyName} from './party.js';
import {derivedView} from './derived-cache.js';
import {isNonSceneLookup} from './party-events.js';
import {addressedPartyName} from './party-story.js';
import {sceneSpeaker} from './scene-memory.js';
import {adventureDay,recordedTurnMinutes,WORLD_MINUTES} from './world-clock.js';

const tiers = [
  {stage:'원수',min:-100}, {stage:'적대 관계',min:-89}, {stage:'경계하는 사이',min:-59},
  {stage:'서먹한 사이',min:-29}, {stage:'얼굴만 아는 사이',min:0}, {stage:'아는 사이',min:10},
  {stage:'동료',min:30}, {stage:'친구',min:60}, {stage:'절친',min:90},
];
const confirmedScores = new Map([
  ['원수',-90], ['적대 관계',-60], ['경계하는 사이',-30], ['서먹한 사이',-1],
  ['얼굴만 아는 사이',0], ['아는 사이',10], ['동료',30], ['친구',60], ['가까운 친구',60],
  ['절친',90], ['절친한 친구',90],
]);
export const affinityEventPoints = Object.freeze({insult:-12, betrayal:-35, apology:8, reconcile:20});
const tierAt = score => tiers.findLastIndex(tier=>score>=tier.min);
// 확정 관계가 보장하는 신뢰 바닥값. 단계 이름과 어긋나지 않도록 친구 60·절친 90을 따르고,
// 연인 계열은 동행 혜택 표와 같은 60·80·90, 그 밖의 따뜻한 관계(스승·라이벌 등)는 30이다.
const romanticTrustFloors = new Map([['연인',60], ['약혼자',80], ['부부',90]]);
const coldRelations = new Set(['원수','적대 관계','경계하는 사이','서먹한 사이','헤어진 사이']);
export function confirmedTrustFloor(value) {
  if (romanticTrustFloors.has(value)) return romanticTrustFloors.get(value);
  if (coldRelations.has(value)) return 0;
  const target = confirmedScores.get(value);
  return target === undefined ? 30 : Math.max(0,target);
}

// 신뢰를 쓰는 기록은 값 하나만 움직인다. 0 이상은 신뢰와 호감도가 같은 숫자이고,
// 갈등으로 0 아래로 내려간 만큼만 호감도에 음수로 남는다(그동안 신뢰는 0).
const relationBase = record => record.score<0 ? record.score : record.trust;
function setRelation(record,value) {
  record.score = value;
  record.trust = Math.max(0,Math.min(100,value));
}
// The affinity replay normalizes every declaration in the chronicle on each
// render. The result depends only on the text, so remember recent answers.
const declarationKeys = new Map();
const declarationKey = text => {
  let key = declarationKeys.get(text);
  if (key === undefined) {
    key = text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,'');
    if (declarationKeys.size >= 4000) declarationKeys.clear();
    declarationKeys.set(text,key);
  }
  return key;
};
const naturalDailyLimit = 6;
const dailyGainLimit = 10;
const companionshipMinutes = 24 * 60;
const utterance = /[?？]\s*[”’"']?$|^[“‘「"'].+[”’」"']$|^(?:안녕|고마워|고맙|감사해|반가워|반갑)|^(?:응|네|맞아(?:요)?|알겠(?:어(?:요)?|습니다))(?=[,.!?，。！？]|$)/u;
const conversationAction = /(?:인사|대화|이야기|얘기|질문|대답|부탁)(?:를|을)?\s*(?:나눈다|나눴다|건넨다|건넸다|청한다|한다|했다)|말을\s*(?:건다|걸었다|건넨다|건넸다)|묻는다|물었다|물어본다|물어봤다|(?:알려|들려|말해)\s*줘/u;
const personalRemarks = [
  /(?:고마워(?:요)?|고맙(?:다|습니다)|감사(?:해(?:요)?|합니다)|(?:감사|고마움)(?:의\s*말)?(?:을|를)\s*전(?:한다|했다))$/u,
  /(?:힘내(?:세요|요)?|잘\s*해낼\s*(?:거야|거예요)|(?:응원|격려|위로)(?:해(?:요|줄게)?|할게(?:요)?|한다|했다|합니다)|(?:네|너의|당신)\s*잘못이\s*아니(?:야|에요)|곁에\s*있(?:어\s*줄게|을게)(?:요)?)$/u,
  /(?:약속(?:을|은)?\s*(?:지켰(?:어(?:요)?|다|습니다)|지킬게(?:요)?|지킨다)|약속(?:할게(?:요)?|해(?:요)?|합니다|한다))$/u,
];
// Match a statement the player actually made, including a quoted line in a roleplay action.
function personalRemark(words) {
  if (/만약|가령|(?:다|라)면|쓰인|적힌|적혀|쓰여/u.test(words)) return false;
  return words.split(/[.!！。,…“”‘’「」"']/u).some(clause=>{
    const statement = clause.trim();
    if (!statement || /(?:^|\s)(?:안|못)\s*\S+$/u.test(statement)) return false;
    return personalRemarks.some(pattern=>pattern.test(statement));
  });
}

// These local responses identify the NPC who acknowledges the player in narration.
const narratedReplies = new Set(['party.greeting','party.thanks','party.talk','party.route']);
function replyName(line,state) {
  if (line.role==='companion') return sceneSpeaker(line,state);
  if (line.role==='gm' && line.source!=='ai' && narratedReplies.has(line.topic)) {
    return /^(.+?)(?:은|는|이|가)\s/u.exec(line.text)?.[1];
  }
  return null;
}

function addScore(record,points,trust=true) {
  if (trust && record.trust!==undefined) {
    setRelation(record,Math.max(-100,Math.min(Math.min(100,record.ceiling),relationBase(record)+points)));
    return;
  }
  record.score = Math.max(-100,Math.min(record.ceiling,record.score+points));
  if (trust && record.trust!==undefined) record.trust=Math.max(0,Math.min(100,record.trust+points));
}

function awardGain(record,points,day,communication,trust=true) {
  if (trust && record.trust!==undefined) {
    if (record.trustGainDay!==day) {
      record.trustGainDay=day;record.trustGainedToday=0;record.trustNaturalToday=0;
    }
    const available=communication ? dailyGainLimit-record.trustGainedToday
      : Math.min(dailyGainLimit-record.trustGainedToday,naturalDailyLimit-record.trustNaturalToday);
    const base=relationBase(record);
    const gain=Math.max(0,Math.min(points,available,Math.min(100,record.ceiling)-base));
    if (gain) setRelation(record,base+gain);
    record.trustGainedToday+=gain;
    if (!communication) record.trustNaturalToday+=gain;
    return gain;
  }
  if (record.gainDay !== day) {
    record.gainDay = day;
    record.gainedToday = 0;
    record.naturalToday = 0;
  }
  const remaining = dailyGainLimit-record.gainedToday;
  const allowance = communication ? remaining : Math.min(remaining,naturalDailyLimit-record.naturalToday);
  const before = record.score;
  addScore(record,Math.min(points,allowance),false);
  const gained = record.score-before;
  record.gainedToday += gained;
  if (!communication) record.naturalToday += gained;
  let trustGain=0;
  if (trust && record.trust!==undefined) {
    if (record.trustGainDay!==day) {
      record.trustGainDay=day;record.trustGainedToday=0;record.trustNaturalToday=0;
    }
    const available=communication ? dailyGainLimit-record.trustGainedToday
      : Math.min(dailyGainLimit-record.trustGainedToday,naturalDailyLimit-record.trustNaturalToday);
    trustGain=Math.max(0,Math.min(points,available,100-record.trust));
    record.trust+=trustGain;record.trustGainedToday+=trustGain;
    if (!communication) record.trustNaturalToday+=trustGain;
  }
  return Math.max(gained,trustGain);
}

function awardOnce(record,key,points,day,communication=false) {
  if (record && !record.seen.has(key) && awardGain(record,points,day,communication)>0) record.seen.add(key);
}

// A companion can comment on any field action, even when the player never spoke.
function dialoguePartner(state,action,lines) {
  const replies = lines.filter(line=>!line.bondId && (!line.replyTo || line.replyTo===action.id) && replyName(line,state));
  if (!replies.length) return null;
  const words = action.text.trim();
  if (/혼잣말|속으로|아무\s*말\s*없이/u.test(words)) return null;
  const speakers = [...new Set(replies.map(line=>replyName(line,state)))];
  const personal = personalRemark(words);
  const subject = personal && /^([가-힣]+?)(?:이가|이|가|은|는)\s/u.exec(words)?.[1];
  if (subject && resolveSpeakerAlias(subject,[...speakers,...listPartyNames(state.player.name)])) return null;
  const speech = personal || utterance.test(words) || conversationAction.test(words) || replies.some(line=>line.topic==='answer');
  const address = personal ? words.replace(/(을|를)\s+(?=(?:진심으로\s*)?(?:응원|격려|위로))/gu,'에게 ') : words;
  let name;
  if (/(?:에게|한테)|[,，]|(?:아|야|씨|님)(?=[\s.!?？])/u.test(address)) {
    name = addressedPartyName({player:state.player,place:action.place,scenePeople:speakers,log:[]},address,{vocativeOnly:!speech});
  }
  if (!name && speech && speakers.length===1) name=speakers[0];
  const reply = name && replies.find(line=>replyName(line,state)===name);
  return reply ? {name,reply,points:personal ? 2 : 1} : null;
}

function turnDialogue(state,action,lines) {
  if (!action) return null;
  if (lines.some(line=>line.recoveryAction)) return null;
  if (action.answerDeleted || Object.hasOwn(action,'dialogueAffinity')) {
    const credit=action.dialogueAffinity;
    if (!credit || !validPartyName(credit.person) || ![1,2].includes(credit.points)) return null;
    const reply=lines.find(line=>line.id===credit.after);
    return reply ? {name:credit.person,points:credit.points,reply} : null;
  }
  if (action.sceneAction && action.sceneAction!=='act' || isNonSceneLookup(action) ||
      lines.some(line=>line.audience==='player' || ['player.sheet','cast.record','floor.report'].includes(line.topic))) return null;
  return dialoguePartner(state,action,lines);
}

export function retainedDialogueAffinity(state,action,deleted,{onlyIfDeleted=false}={}) {
  const lines=state.log.filter(line=>line.turn===action.turn);
  const talk=turnDialogue(state,action,lines);
  if (!talk || !validPartyName(talk.name)) return null;
  if (onlyIfDeleted && !deleted.has(talk.reply)) return null;
  // Keep the award at its original position relative to other receipts and daily caps.
  const anchor=lines.slice(0,lines.indexOf(talk.reply)+1).findLast(line=>!deleted.has(line));
  return anchor ? {person:talk.name,points:talk.points,after:anchor.id} : null;
}

function conflict(record) {
  // Repair can restore what the conflict cost, even when someone started out a friend.
  record.repairLimit ??= record.score;
  record.apologized = false;
}

function settleInteraction(record,event,key,day) {
  const points = affinityEventPoints[event];
  if (points < 0) {
    if (record.seen.has(key)) return;
    record.seen.add(key);
    conflict(record);
    addScore(record,points);
  } else {
    if (record.repairLimit === null || (event === 'apology' && record.apologized)) return;
    record.ceiling = 100;
    const repair = Math.min(points,Math.max(0,record.repairLimit-record.score));
    if (repair>0 && !awardGain(record,repair,day,true)) return;
    if (event === 'apology') record.apologized = true;
    else record.repairLimit = null;
  }
}

function confirm(record,value,day) {
  if (!record || typeof value !== 'string' || !value.trim()) return;
  record.confirmed = value;
  record.agreedAt = null;
  record.ceiling = 100;
  record.repairLimit = null;
  const target = confirmedScores.get(value);
  if (record.trust!==undefined) {
    // 확정은 일일 한도와 상관없이 바로 효력이 난다. 따뜻한 관계는 바닥값까지 올리고 깎지 않는다.
    if (target!==undefined && target<0) {
      conflict(record);
      record.repairLimit = Math.max(0,record.repairLimit);
      record.ceiling = target;
      if (tierAt(relationBase(record))!==tierAt(target)) setRelation(record,target);
      return;
    }
    const floor=confirmedTrustFloor(value);
    if (floor>relationBase(record)) setRelation(record,floor);
    // 지금 신뢰보다 낮은 관계로 확정해도 쌓은 신뢰는 그대로 두고, 단계 이름만 확정한 관계로 보인다.
    record.stageCap = target!==undefined && tierAt(relationBase(record))>tierAt(target) ? tierAt(target) : null;
    return;
  }
  if (target === undefined) return;
  if (target < 0) {
    conflict(record);
    record.repairLimit = Math.max(0,record.repairLimit);
    record.ceiling = target;
  }
  if (tierAt(record.score) === tierAt(target)) return;
  if (target>record.score) {
    awardGain(record,target-record.score,day,true,false);
    // An agreement takes effect even when today's remaining points cannot reach the tier.
    if (target>=0 && record.score<target) record.agreedAt = record.score;
  } else record.score = target;
}

// Replay committed turns in order, applying an optional saved correction after its turn.
export function characterAffinities(state) {
  return derivedView(state, 'affinities', computeCharacterAffinities);
}

function computeCharacterAffinities(state) {
  const records = new Map();
  const nextCompanionBonus = new Map();
  const prior = new Map((state.player?.priorBonds || []).map(row=>[row.person,row]));
  const trustLedger=state.career?.relationshipTrust;
  let trustActive=false;
  function activateTrust() {
    if (!trustLedger || trustActive) return;
    trustActive=true;
    for (const entry of trustLedger.baselines) {
      const record=person(entry.name);
      if (record) record.trust=entry.trust;
    }
    for (const record of records.values()) {
      record.trust ??= 0;
      // 이 시점부터 호감도는 신뢰를 따른다. 갈등 중(음수)인 기록만 그 깊이를 남긴다.
      if (record.score<0) record.trust=0;
      else record.score=record.trust;
      record.agreedAt=null;
      record.trustGainDay=record.gainDay;
      record.trustGainedToday=record.gainedToday;
      record.trustNaturalToday=record.naturalToday;
    }
  }
  let elapsedMinutes=0, previousTurn=0, previousPlace;
  function person(name) {
    if (!name || !validPartyName(name) || name === state.player?.name) return null;
    if (!records.has(name)) records.set(name,{
      name, score:0, confirmed:null, agreedAt:null, ceiling:100, repairLimit:null, apologized:false, seen:new Set(), gainDay:null, gainedToday:0, naturalToday:0, lastMailDay:-999,
      ...(trustActive ? {trust:0,trustGainDay:null,trustGainedToday:0,trustNaturalToday:0} : {}),
    });
    return records.get(name);
  }
  function join(record) {
    if (record && !nextCompanionBonus.has(record)) nextCompanionBonus.set(record,elapsedMinutes+companionshipMinutes);
  }
  function advanceTime(minutes) {
    elapsedMinutes += minutes;
    for (const [record,due] of nextCompanionBonus) {
      if (due>elapsedMinutes) continue;
      const periods = Math.floor((elapsedMinutes-due)/companionshipMinutes)+1;
      for (let i=0; i<periods && (record.score<record.ceiling || record.trust!==undefined && record.trust<100); i++) {
        awardGain(record,2,adventureDay(state.clock,due+i*companionshipMinutes),false);
      }
      nextCompanionBonus.set(record,due+periods*companionshipMinutes);
    }
  }
  const pendingTurn = state.pendingReply?.turn ?? Infinity;
  const log = state.log || [];
  const missingTrustAnchor=trustLedger?.anchorId && !log.some(line=>line.id===trustLedger.anchorId);
  const baselineIds=trustLedger?.baselineIds ? new Set(trustLedger.baselineIds) : null;
  if (trustLedger?.anchorId===null) activateTrust();
  for (let start=0; start<log.length;) {
    const turn = log[start].turn;
    let end=start+1;
    while (end<log.length && log[end].turn===turn) end++;
    if (turn>=pendingTurn) { start=end; continue; }
    const lines = log.slice(start,end);
    const recoveryTurn=lines.some(line=>line.recoveryAction);
    const action = lines.find(line=>line.role==='player');
    if (turn>previousTurn) {
      const skipped = turn-previousTurn-1;
      if (skipped) advanceTime(skipped*WORLD_MINUTES.action);
      const ascent = lines.find(line=>line.role==='system' && line.place!==previousPlace && Array.isArray(line.ascentParty));
      if (ascent) {
        const party = new Set(ascent.ascentParty.map(person).filter(Boolean));
        for (const record of nextCompanionBonus.keys()) if (!party.has(record)) nextCompanionBonus.delete(record);
        for (const record of party) join(record);
      }
      // New combat, recovery and failure spend time without farming companionship.
      const combatTime=trustActive && lines.some(line=>line.combatTactic?.crisis ||
        line.combatHit?.exchangeVersion>=4 || line.combatTactic?.exchangeVersion>=4);
      if (!recoveryTurn && !combatTime) advanceTime(recordedTurnMinutes(previousPlace,lines));
      else {
        const minutes=recordedTurnMinutes(previousPlace,lines);
        elapsedMinutes+=minutes;
        for (const [record,due] of nextCompanionBonus) nextCompanionBonus.set(record,due+minutes);
      }
    } else if (turn===0 && !lines.some(line=>line.openingChoice) && lines.some(line=>line.role==='gm' &&
        (line.place==='hall' || line.place==='bellgate' && line.topic==='campaign.opening')) &&
        lines.some(line=>line.role==='companion' && sceneSpeaker(line,state)==='남라온')) {
      // Both original openings assigned Raon as a traveller before join receipts existed.
      join(person('남라온'));
    }
    previousTurn=turn;
    previousPlace=action?.place ?? lines[0].place;
    const day = adventureDay(state.clock,elapsedMinutes);
    const words = action?.text ? declarationKey(action.text) : '';
    const respondent = words ? turnDialogue(state,action,lines) : null;
    // A repair or an insult gets its own effect, not an extra conversation bonus.
    const interactions = new Map();
    for (const line of lines) {
      if (line.role==='system' && words && Object.hasOwn(affinityEventPoints,line.affinityEvent) &&
          line.replyTo===action?.id && !interactions.has(line.person)) interactions.set(line.person,line);
    }
    for (const line of lines) {
      // Deleting old prose must not absorb later zero-turn gifts into its baseline.
      if (missingTrustAnchor && baselineIds && turn===trustLedger.throughTurn &&
          line.role==='system' && !baselineIds.has(line.id)) activateTrust();
      if ((line.role==='system' && line.partyAction) || (line.role==='gm' && line.openingChoice && line.partyAction==='meet')) {
        const record = person(line.person);
        if (line.partyAction==='join') join(record);
        if (line.partyAction==='leave') nextCompanionBonus.delete(record);
        if (!recoveryTurn && line.partyAction==='cooperate' && ['local','ai'].includes(line.source) && line.replyTo===action?.id && action) {
          awardOnce(record,'cooperate:'+line.place,2,day);
        }
      }
      if (line.role==='companion') person(sceneSpeaker(line,state));
      if (!recoveryTurn && line.role==='system') {
        if (Array.isArray(line.ascentParty)) line.ascentParty.forEach(person);
        // 장면이 직접 정한 호감 변화(가나안 간부 시작, 사공묵이 길표를 본 일 등). 한 줄에 한 번만 센다.
        const shifts = [].concat(line.affinityShift || []).filter(shift => shift?.person && Number.isInteger(shift.points));
        if (line.cityEvent && Array.isArray(line.people) && !line.recoveryAction) {
          for (const name of line.people) {
            if (!shifts.some(shift => shift.person === name)) awardOnce(person(name),'event:'+line.cityEvent,2,day);
          }
        }
        for (const shift of shifts) {
          const record = person(shift.person);
          const key = 'shift:'+line.id+':'+shift.person;
          if (record && !record.seen.has(key)) {
            record.seen.add(key);
            addScore(record,shift.points);
          }
        }
        // 종루 소식 결말을 함께 맺은 동행은 함께 겪은 현장 사건으로 센다.
        if (line.worldEvent?.resolved && Array.isArray(line.worldEvent.party)) {
          for (const name of line.worldEvent.party) awardOnce(person(name),'world-event:'+line.worldEvent.id,2,day);
        }
        if (line.giftAction?.person) {
          const g = line.giftAction;
          const record = person(g.person);
          if (record) {
            const key = 'gift:' + line.id;
            if (!record.seen.has(key)) {
              record.seen.add(key);
              if (g.reconcile) {
                record.ceiling = 100;
                record.repairLimit = null;
                record.apologized = false;
                if (g.liftBreakup && record.confirmed === '헤어진 사이') record.confirmed = null;
              }
              if (Number.isInteger(g.points)) {
                if (g.points > 0) {
                  if (g.bypassDailyCap) addScore(record, g.points);
                  else awardGain(record, g.points, day, true);
                } else if (g.points < 0) {
                  addScore(record, g.points);
                }
              }
              if (g.relationSet) confirm(record, g.relationSet, day);
            }
          }
        }
        // 평상(쪽지함) 호감 영수증: 첫 부탁 +4/+6 (갈등 있는 서먹한 사이는 사과 규칙 +8), 방문 +3(1회), 또 부탁 +2. 하루 한도(자연 6 · 전체 10) 안.
        if (line.gateAction?.person) {
          const ga = line.gateAction;
          const record = person(ga.person);
          if (record) {
            if (ga.kind === 'first') {
              const key = 'gate-first:' + ga.person;
              if (!record.seen.has(key)) {
                record.seen.add(key);
                if (ga.apology && record.repairLimit !== null) {
                  settleInteraction(record, 'apology', 'gate-apology:' + ga.person, day);
                } else if (Number.isInteger(ga.points) && ga.points > 0) {
                  awardGain(record, ga.points, day, true);
                }
              }
            } else if (ga.kind === 'visit' || (ga.kind === 'porch-dialogue' && ga.visitKey === 'gate-visit:'+ga.person)) {
              const key = ga.visitKey || ('gate-visit:' + ga.person);
              if (!record.seen.has(key) && Number.isInteger(ga.points) && ga.points > 0) {
                record.seen.add(key);
                awardGain(record, ga.points, day, true);
              }
            } else if (ga.kind === 'again') {
              const key = 'gate-again:' + (ga.noteId || line.id);
              if (!record.seen.has(key) && Number.isInteger(ga.points) && ga.points > 0) {
                record.seen.add(key);
                awardGain(record, ga.points, day, true);
              }
            } else if (ga.kind === 'tea-share' || ga.kind === 'tea-favor' || ga.kind === 'tea-trace') {
              const key = ga.shareKey || ga.favorKey || ga.traceKey || (`gate-${ga.kind}:` + line.id);
              if (!record.seen.has(key) && Number.isInteger(ga.points) && ga.points > 0) {
                record.seen.add(key);
                awardGain(record, ga.points, day, true);
              }
            }
          }
        }
        // 안채 방 일상 · 기념일 · 만찬 호감 영수증: 일상 하루 1회, 기념일 구간별 1회, 만찬 하루 1회.
        if (line.annexAction?.person && Number.isInteger(line.annexAction.points) && line.annexAction.points > 0) {
          const ax = line.annexAction;
          const record = person(ax.person);
          if (record) {
            const bucket = ax.kind === 'anniv' ? ('anniv:' + (ax.mark ?? line.id))
              : ax.kind === 'feast' ? ('feast:' + (ax.day ?? day))
              : ('routine:' + (ax.day ?? day));
            const key = 'annex:' + ax.person + ':' + bucket;
            if (!record.seen.has(key)) {
              record.seen.add(key);
              awardGain(record, ax.points, day, true);
            }
          }
        }
        if (line.companionHeal?.person && Number.isInteger(line.companionHeal.points) && line.companionHeal.points > 0) {
          awardOnce(person(line.companionHeal.person),'heal:'+line.id,line.companionHeal.points,day,true);
        }
        if (line.questAffinity?.person && Number.isInteger(line.questAffinity.points) && line.questAffinity.points > 0) {
          awardOnce(person(line.questAffinity.person),'quest:'+line.id,line.questAffinity.points,day,false);
        }
        // 편지 답장 첫 열람 (+2, 인물당 7일 1회, 하루 10점 한도 안) · 사과 답장 갈등 회복(최대 +8)
        if (line.letter?.action === 'open' && line.letter.fromKind === 'fixed' && line.letter.from) {
          const record = person(line.letter.from);
          if (record) {
            if (line.letter.kind === 'reply') {
              const key = 'mail-reply:' + line.letter.id;
              if (!record.seen.has(key) && day - record.lastMailDay >= 7) {
                if (awardGain(record, 2, day, true) > 0) {
                  record.seen.add(key);
                  record.lastMailDay = day;
                }
              }
            }
            if (line.letter.apology) {
              settleInteraction(record, 'apology', 'mail-apology:' + line.letter.id, day);
            }
          }
        }
        if (line.rpChange?.field==='relationship') {
          const record = person(line.rpChange.person);
          const key = 'fact:'+(line.rpUpdateOf || line.id);
          if (record && !record.seen.has(key)) {
            record.seen.add(key);
            confirm(record,line.rpChange.value,day);
          }
        }
        if (interactions.get(line.person)===line) {
          const record = person(line.person);
          if (record) settleInteraction(record,line.affinityEvent,line.affinityEvent+':'+words,day);
        }
      }
      if (line===respondent?.reply && !interactions.has(respondent.name)) {
        awardOnce(person(respondent.name),'talk:'+words,respondent.points,day,true);
      }
      if (line.id===trustLedger?.anchorId) activateTrust();
      // 수첩에서 직접 정한 신뢰는 일일 획득량을 건드리지 않는다. 호감도와 관계 단계는 신뢰를 따른다.
      const setTrust=line.role==='system' && line.trustChange;
      if (setTrust && Number.isInteger(setTrust.value) && setTrust.value>=0 && setTrust.value<=100 &&
          (!setTrust.prior || prior.get(setTrust.person)?.trust!=null)) {
        const record=person(setTrust.person);
        if (record) setRelation(record,setTrust.value);
      }
    }
    if (state.affinityCheckpoint && turn===state.affinityCheckpoint.throughTurn) {
      for (const [name,score] of Object.entries(state.affinityCheckpoint.scores)) {
        const record = person(name);
        if (!record) continue;
        // 신뢰로 옮기던 시점의 옛 보정값은 이미 신뢰 출발점에 들어 있으니 다시 덮어쓰지 않는다.
        // 다만 갈등(음수) 깊이는 출발점(신뢰 0)에 담기지 않으므로 그대로 남긴다.
        if (record.trust!==undefined && trustLedger?.anchorId!==null && turn<=trustLedger?.throughTurn && score>=0) continue;
        if (record.repairLimit!==null) record.repairLimit=Math.min(100,score+Math.max(0,record.repairLimit-record.score));
        if (score>record.ceiling) record.ceiling=100;
        if (record.trust!==undefined) setRelation(record,score);
        else record.score=score;
      }
    }
    if (missingTrustAnchor && turn===trustLedger.throughTurn) activateTrust();
    start=end;
  }
  // Legacy training slots sometimes only record the current companion. A
  // staged scene used to preview an AI turn can also contain uncommitted arrivals.
  if (state.turn < pendingTurn || !state.pendingReply) {
    for (const name of [state.companion,state.encounter,...(state.partyMembers || []),...(state.scenePeople || [])]) person(name);
  }
  const summaries = new Map();
  for (const name of prior.keys()) person(name);
  for (const record of records.values()) {
    const {name,score} = record;
    const history=prior.get(name);
    const fromHistory=history && !record.confirmed && score>=0;
    const confirmed=fromHistory ? history.relation : record.confirmed;
    const agreedTier = record.agreedAt!==null && score>=record.agreedAt ? tierAt(confirmedScores.get(confirmed)) : -1;
    const reached = Math.max(tierAt(score),agreedTier);
    const index = Number.isInteger(record.stageCap) && score>=0 ? Math.min(reached,record.stageCap) : reached;
    const special = fromHistory || (confirmed && !confirmedScores.has(confirmed));
    const next = special || index<reached ? null : tiers[index+1];
    summaries.set(name,{name,score,confirmed,stage:special ? confirmed : tiers[index].stage,
      ...(record.trust!==undefined ? {trust:record.trust} : {}),
      nextStage:next?.stage ?? null,nextScore:next?.min ?? null,
      canApologize:record.repairLimit!==null && !record.apologized,canReconcile:record.repairLimit!==null});
  }
  return summaries;
}
