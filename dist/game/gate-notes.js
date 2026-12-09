// 뒤뜰 7번째 갈피 「평상」 핵심 규칙.
// 아직 가깝지 않은 고정 인물(28명, 호감 -29~29)이 아침 6시마다 부탁 쪽지를 꽂고,
// 쪽지함에 물건을 넣으면 다음 아침 6시 답례 쪽지(답례품 · 숨은 취향 1 · 정본 인연 1),
// 그다음 아침 평상(대문 앞) 방문 → 「트인 사이」로 이어진다.
// 창 행동은 턴 · 게임 시간 · 모델 호출 0. 방문 맞이하기만 보통 장면 턴 + 문맥 한 줄.
import {
  GATE_AGAIN_COOLDOWN_DAYS,
  GATE_BOARD_LIMIT,
  GATE_CATEGORIES,
  GATE_EXPIRE_DAYS,
  GATE_LOG_LIMIT,
  GATE_MORNING_HOUR,
  GATE_NOTE_BY_PERSON,
  GATE_NOTES_28,
  GATE_PAPERS,
  GATE_VISIT_WAIT_DAYS,
  PORCH_PROP_BY_ID,
  PORCH_PROPS,
  TASTE_LABELS,
  gateItemName,
  initialGate,
  isGateOpenBond,
  isTeaTrayItem,
  itemMatchesCategory,
  itemMatchesWish,
  restoreGate,
} from './gate-notes-data.js';
import {castCanon} from './cast-canon-data.js';
import {characterAffinities} from './affinity.js';
import {partyRoster,travellingParty} from './party.js';
import {npcOnActivity} from './npc-activities.js';
import {canaanSecretStage} from './canaan.js';
import {homeCitySpec,isAtHomeCity} from './home-city.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {labOpen,yardBlock,yardOpen} from './yard.js';
import {ranchOpen} from './ranch.js';
import {backyardMinutes,worldTime} from './world-clock.js';

export {
  GATE_BOARD_LIMIT,
  GATE_CATEGORIES,
  GATE_NOTE_BY_PERSON,
  GATE_NOTES_28,
  GATE_PAPERS,
  PORCH_PROPS,
  gateItemName,
  isGateOpenBond,
} from './gate-notes-data.js';

const DAY_MINUTES = 24 * 60;
const CAST_BY_NAME = new Map(castCanon.map(c=>[c.name,c]));
const CANAAN_SPOILER_RE = /세뇌|여동생|가짜\s*오빠|기억을\s*잃은/u;

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);

function hash32(text) {
  let h=2166136261;
  for (let i=0; i<text.length; i++) h=Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function gateOf(state) {
  return state?.tower?.yard?.gate || null;
}

function ensureGate(state) {
  const yard=state?.tower?.yard;
  if (!plain(yard)) return null;
  restoreGate(yard);
  return yard.gate;
}

function pushGateLog(state, text) {
  const g=ensureGate(state);
  if (!g) return text;
  const line=String(text || '').slice(0,240);
  if (!line) return '';
  g.log.unshift(line);
  g.log.length=Math.min(g.log.length,GATE_LOG_LIMIT);
  const y=state?.tower?.yard;
  if (Array.isArray(y?.log)) {
    y.log.unshift(('평상 · '+line).slice(0,240));
    y.log.length=Math.min(y.log.length,20);
  }
  return line;
}

// ------------------------------------------------------------------ 시각 · 시설 판정

// 현재 화면 시계 기준 가장 최근에 지난 아침 6시의 날짜 인덱스.
export function gateMorningDay(state) {
  const t=worldTime(state);
  return t.hour < GATE_MORNING_HOUR ? t.day - 1 : t.day;
}

// 다음 아침 6시까지의 뒤뜰 분 (ranch-shipping.js nextPickupAt과 동일 규칙).
export function nextGateMorningAt(state) {
  const {hour,minute}=worldTime(state);
  let until=(GATE_MORNING_HOUR*60-(hour*60+minute)+DAY_MINUTES)%DAY_MINUTES;
  if (until===0) until=DAY_MINUTES;
  return backyardMinutes(state.clock)+until;
}

export function gateFacilityOpen(state, category) {
  const spec=GATE_CATEGORIES[category];
  if (!spec) return false;
  if (spec.facility==='yard') return yardOpen(state);
  if (spec.facility==='ranch') return ranchOpen(state);
  if (spec.facility==='lab') return labOpen(state);
  if (spec.facility==='pet') return yardOpen(state) && catRoster(state).some(r=>r.owned);
  return false;
}

// 평상 방문은 0층 문턱도시 또는 플레이어 주거 도시에서만 맞이할 수 있다.
export function canReceivePorchVisitHere(state) {
  return atBackyard(state) || isAtHomeCity(state);
}

// ------------------------------------------------------------------ 인연 공개 (가나안 비밀 단계 준수)

function resolveCanonRel(state, person) {
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const cast=CAST_BY_NAME.get(person);
  const rels=Array.isArray(cast?.relationships) ? cast.relationships : [];
  if (!rels.length) return null;
  const allowSecret=canaanSecretStage(state) >= 4;
  const safe=rels.filter(r=>allowSecret || !CANAAN_SPOILER_RE.test(r.note || ''));
  if (!safe.length) return null;
  const picked=safe.find(r=>r.name===entry?.relTarget) || safe[0];
  return {with:picked.name, note:picked.note};
}

function personHomePlaces(person) {
  const cast=CAST_BY_NAME.get(person);
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const set=new Set();
  if (entry?.homePlace) set.add(entry.homePlace);
  if (cast?.hometown?.place) set.add(cast.hometown.place);
  for (const h of cast?.haunts || []) set.add(h);
  return set;
}

function metRecently(state, person, withinDays=7) {
  const curDay=worldTime(state).day;
  const log=state?.log || [];
  for (let i=log.length-1; i>=0 && i>=log.length-160; i--) {
    const line=log[i];
    if (!line) continue;
    const hit=line.person===person || line.speaker===person ||
      (Array.isArray(line.people) && line.people.includes(person)) ||
      (line.giftAction?.person===person);
    if (!hit) continue;
    if (Number.isFinite(line.day)) return curDay-line.day <= withinDays;
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ 후보 선별 · 또 부탁 생성

function activeRequests(g) {
  return (g?.board || []).filter(n=>n.kind==='first' || n.kind==='again');
}

function pickAgainSpec(state, person, day) {
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const openCats=['tea','bread','sweet','crop','hearty','soup','flora','fiber','ranch_food','tool']
    .filter(cat=>gateFacilityOpen(state,cat));
  const preferred=gateFacilityOpen(state,entry.category) ? entry.category : (openCats[0] || 'tea');
  const pool=openCats.length ? [preferred,...openCats] : [preferred];
  const cat=pool[hash32(`${state.id}|gate-again-cat|${day}|${person}`) % pool.length];
  const qty=cat==='crop' ? 2 : 1;
  const catLabel=GATE_CATEGORIES[cat]?.label || '물건';
  return {
    cat,
    qty,
    body:`지난번엔 고마웠어요. 혹시 남는 ${catLabel} ${qty}개쯤 있으면 쪽지함에 부탁해도 될까요.`,
  };
}

function selectMorningCandidate(state, g, morningDay) {
  if (!yardOpen(state)) return null;
  if (activeRequests(g).length >= GATE_BOARD_LIMIT) return null;

  const roster=partyRoster(state);
  const known=new Set(roster.known || []);
  const party=new Set(travellingParty(state));
  const affinities=characterAffinities(state);
  const homeCityId=homeCitySpec(state)?.cityId || null;

  const onBoard=new Set(g.board.map(n=>n.from));
  const inBox=new Set(g.box.map(b=>b.from));

  const candidates=[];
  for (const entry of GATE_NOTES_28) {
    const name=entry.person;
    if (!known.has(name) && !affinities.has(name)) continue;
    if (party.has(name)) continue;
    if (npcOnActivity(state,name)) continue;
    if (onBoard.has(name) || inBox.has(name)) continue;

    const aff=affinities.get(name) || {score:0};
    const score=aff.score ?? 0;
    // 대상: 호감 -29 ~ 29. -30 이하는 경계(사과 편지 쪽), 30 이상은 동료(졸업).
    if (score < -29 || score >= 30) continue;

    const st=g.steps[name];
    const step=st?.step ?? 0;
    // 이미 답례 수령(2) 또는 대문 방문 대기(3) 중이면 새 부탁을 꽂지 않는다.
    if (step===2 || step===3) continue;

    if (step < 4) {
      if (!gateFacilityOpen(state, entry.category)) continue;
      candidates.push({
        person:name,
        kind:'first',
        cold:score < 0,
        priorityFirst:1,
        priorityRecent:metRecently(state,name,7) ? 1 : 0,
        priorityHome:homeCityId && personHomePlaces(name).has(homeCityId) ? 1 : 0,
        tie:hash32(`${state.id || 'slot'}|gate|${morningDay}|${name}`),
      });
    } else {
      // 트인 사이: 7일 간격 「또 부탁」 (동료 30 미만일 때만).
      const lastAgain=g.again[name] ?? -999;
      if (morningDay - lastAgain < GATE_AGAIN_COOLDOWN_DAYS) continue;
      if (!yardOpen(state)) continue;
      candidates.push({
        person:name,
        kind:'again',
        cold:false,
        priorityFirst:0,
        priorityRecent:metRecently(state,name,7) ? 1 : 0,
        priorityHome:homeCityId && personHomePlaces(name).has(homeCityId) ? 1 : 0,
        tie:hash32(`${state.id || 'slot'}|gate|${morningDay}|${name}`),
      });
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a,b)=>
    (b.priorityFirst - a.priorityFirst) ||
    (b.priorityRecent - a.priorityRecent) ||
    (b.priorityHome - a.priorityHome) ||
    (a.tie - b.tie)
  );
  return candidates[0];
}

// ------------------------------------------------------------------ 아침 6시 정산 (ranch-shipping.js 패턴)

function appendGateSystemLog(state, text, gateAction=null) {
  if (!Array.isArray(state?.log)) return;
  const entry={
    id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `gate-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
    role:'system',
    place:state.place || 'tower0',
    turn:state.turn ?? 0,
    day:worldTime(state).day,
    text,
    ...(gateAction ? {gateAction} : {}),
  };
  state.log.push(entry);
}

// 정산 대상이 있는지(열 때 불필요한 저장을 피하기 위한 확인).
export function gateSettlementDue(state) {
  if (!yardOpen(state) || !state?.clock) return false;
  const g=gateOf(state);
  if (!g) return true;
  const now=backyardMinutes(state.clock);
  if (g.box.some(b=>b.settleAt <= now)) return true;
  return gateMorningDay(state) > g.lastMorning;
}

// 아침 6시 정산: 쪽지함 답례 처리 · 만료 정리 · 방문 승격 · 오늘의 새 쪽지 1장 꽂기.
// 탑 안에 있어도 답례와 쪽지 갱신은 정산된다.
export function settleGateNotes(state) {
  if (!yardOpen(state) || !state?.clock) return null;
  const g=ensureGate(state);
  if (!g) return null;
  const now=backyardMinutes(state.clock);
  const mDay=gateMorningDay(state);
  const dueBox=g.box.filter(b=>b.settleAt <= now);
  const morningAdvanced=mDay > g.lastMorning;
  if (!dueBox.length && !morningAdvanced) return null;

  const summary={replies:[], posted:null, arrivals:[], expired:[]};
  const affinities=characterAffinities(state);

  // 1) 쪽지함에 넣어 둔 물건 정산 (아침 6시 지남)
  if (dueBox.length) {
    const remainingBox=[];
    for (const item of g.box) {
      if (item.settleAt > now) { remainingBox.push(item); continue; }
      const entry=GATE_NOTE_BY_PERSON.get(item.from);
      const boardIdx=g.board.findIndex(n=>n.id===item.noteId);
      const orig=boardIdx>=0 ? g.board[boardIdx] : null;
      const isFirst=!orig || orig.kind==='first';

      if (isFirst && entry) {
        const aff=affinities.get(item.from);
        const isCold=Boolean(orig?.cold) || ((aff?.score ?? 0) < 0);
        const hasConflict=Boolean(aff?.canApologize || aff?.canReconcile);
        const points=item.isWish ? 6 : 4;
        const rewardId=entry.rewardItem;
        if (state.items && rewardId) {
          state.items[rewardId]=(state.items[rewardId] || 0)+1;
        }
        const rel=resolveCanonRel(state, item.from);
        const taste=entry.taste;

        // 호감 영수증: 갈등 기록이 있는 서먹한 사이는 사과 규칙(+8), 아니면 보통 +4/+6.
        const useApology=isCold && hasConflict;
        appendGateSystemLog(
          state,
          `평상 쪽지 답례 · ${josa(item.from,'이','가')} 부탁한 물건을 받아 가고 답례(${gateItemName(rewardId)})를 남겼다.`,
          {
            person:item.from,
            kind:'first',
            noteId:item.noteId,
            points,
            apology:useApology,
            wish:Boolean(item.isWish),
            taste,
            ...(rel ? {rel} : {}),
          }
        );

        g.steps[item.from]={
          step:2,
          at:now,
          replyDay:mDay,
          taste,
          ...(rel ? {rel} : {}),
        };

        const replyCard={
          id:item.noteId,
          from:item.from,
          kind:'reply',
          cat:orig?.cat || entry.category,
          qty:orig?.qty || entry.qty,
          postedAt:mDay,
          paper:entry.paper,
          replyText:entry.reply,
          rewardItem:rewardId,
          revealTaste:taste,
          ...(rel ? {revealRel:rel} : {}),
          isWish:Boolean(item.isWish),
          usedApology:useApology,
        };
        if (boardIdx>=0) g.board[boardIdx]=replyCard;
        else g.board.unshift(replyCard);

        pushGateLog(state, `${item.from} 답례 도착 · ${gateItemName(rewardId)} 수령 · 취향 공개`);
        summary.replies.push(item.from);
      } else if (entry) {
        // 또 부탁 (+2)
        appendGateSystemLog(
          state,
          `평상 쪽지 · ${josa(item.from,'이','가')} 부탁한 물건을 받아 가고 고맙다는 짧은 답장을 남겼다.`,
          {person:item.from, kind:'again', noteId:item.noteId, points:2}
        );
        g.again[item.from]=mDay;
        if (boardIdx>=0) g.board.splice(boardIdx,1);
        pushGateLog(state, `${item.from}의 짧은 부탁을 들어주었다`);
        summary.replies.push(item.from);
      }
    }
    g.box=remainingBox;
  }

  // 2) 아침 6시가 새로 지난 경우: 방문 승격 · 만료 처리 · 새 쪽지 1장
  if (morningAdvanced) {
    // 2a) 답례 다음 아침: step 2 → step 3 (평상 방문 대기, 7일간)
    for (const [person,rec] of Object.entries(g.steps)) {
      if (rec?.step===2 && Number.isSafeInteger(rec.replyDay) && mDay > rec.replyDay) {
        const aff=affinities.get(person);
        if ((aff?.score ?? 0) >= 30) {
          // 이미 동료 이상이면 방문 대기를 건너뛰지 않고 기다려도 괜찮지만, 자연스럽게 대문 방문 가능
        }
        rec.step=3;
        rec.at=now;
        rec.visitUntil=mDay + GATE_VISIT_WAIT_DAYS;
        summary.arrivals.push(person);
        pushGateLog(state, `${josa(person,'이','가')} 평상 대문 앞에 찾아왔다`);
      } else if (rec?.step===3 && Number.isSafeInteger(rec.visitUntil) && mDay > rec.visitUntil) {
        // 7일 지나면 벌칙 없이 다음을 기약하며 대기 해제 (다음에 0층 오면 다시 올 수 있도록 step 2로 되돌리지 않고 gentle 대기 리셋)
        rec.step=2;
        rec.replyDay=mDay;
        delete rec.visitUntil;
        pushGateLog(state, `${person}: 「다음에 들를게요」 쪽지를 남기고 돌아갔다`);
      }
    }

    // 2b) 7일 지난 미접수 부탁 만료 (벌칙 없음)
    const inBoxIds=new Set(g.box.map(b=>b.noteId));
    const kept=[];
    for (const n of g.board) {
      if ((n.kind==='first' || n.kind==='again') && !inBoxIds.has(n.id) && (mDay - n.postedAt) >= GATE_EXPIRE_DAYS) {
        summary.expired.push(n.from);
        pushGateLog(state, `${personLabel(n.from)}: 「다른 데서 구했어요, 고마워요」 쪽지가 내려갔다`);
        continue;
      }
      if (n.kind==='expired' && (mDay - n.postedAt) >= 2) continue;
      kept.push(n);
    }
    g.board=kept;

    // 2c) 새 쪽지 1장 꽂기 (판에 최대 3장)
    const cand=selectMorningCandidate(state, g, mDay);
    if (cand) {
      const entry=GATE_NOTE_BY_PERSON.get(cand.person);
      if (cand.kind==='first') {
        const note={
          id:`gate:${mDay}:${cand.person}`,
          from:cand.person,
          kind:'first',
          cat:entry.category,
          qty:entry.qty,
          postedAt:mDay,
          cold:cand.cold,
          paper:entry.paper,
        };
        g.board.push(note);
        if (!g.steps[cand.person]) g.steps[cand.person]={step:0, at:now};
        summary.posted=cand.person;
        pushGateLog(state, `${josa(cand.person,'이','가')} 코르크판에 쪽지를 꽂았다`);
      } else {
        const spec=pickAgainSpec(state, cand.person, mDay);
        const note={
          id:`gate-again:${mDay}:${cand.person}`,
          from:cand.person,
          kind:'again',
          cat:spec.cat,
          qty:spec.qty,
          postedAt:mDay,
          cold:false,
          paper:entry.paper,
          body:spec.body,
        };
        g.board.push(note);
        g.again[cand.person]=mDay;
        summary.posted=cand.person;
        pushGateLog(state, `${josa(cand.person,'이','가')} 짧은 부탁 쪽지를 남겼다`);
      }
    }

    g.lastMorning=mDay;
  }

  if (!summary.replies.length && !summary.posted && !summary.arrivals.length && !summary.expired.length) return null;
  return summary;
}

function personLabel(name) { return name || '이웃'; }

// ------------------------------------------------------------------ 창 행동 (턴 · 시간 · 모델 0)

function guardGate(state) {
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}

// 쪽지함에 물건 넣기 (또는 모세의 멍냥이 하루 맡기기).
export function putGateItem(state, noteId, itemId) {
  guardGate(state);
  settleGateNotes(state);
  const g=ensureGate(state);
  const note=g?.board.find(n=>n.id===noteId && (n.kind==='first' || n.kind==='again'));
  if (!note) throw new Error('이미 내려간 쪽지야.');
  if (g.box.some(b=>b.noteId===noteId)) throw new Error('이미 쪽지함에 넣어 둔 부탁이야.');

  const entry=GATE_NOTE_BY_PERSON.get(note.from);
  if (!itemMatchesCategory(itemId, note.cat)) throw new Error('이 쪽지에서 부탁한 갈래의 물건이 아니야.');

  let isWish=false;
  let itemLabel='';

  if (note.cat==='pet') {
    const petId=itemId.slice(4);
    const pet=catRoster(state).find(r=>r.owned && r.id===petId);
    if (!pet) throw new Error('데리고 있는 멍냥이를 골라 줘.');
    isWish=pet.duty==='lap' || pet.species==='cat';
    itemLabel=pet.name;
  } else {
    const have=state.items?.[itemId] || 0;
    if (have < note.qty) throw new Error(`${gateItemName(itemId)}이(가) ${note.qty}개 필요해.`);
    state.items[itemId]=have - note.qty;
    if (state.items[itemId] <= 0) delete state.items[itemId];
    isWish=note.kind==='first' && itemMatchesWish(itemId, entry?.wish);
    itemLabel=gateItemName(itemId)+(note.qty>1 ? ` ×${note.qty}` : '');
  }

  const now=backyardMinutes(state.clock);
  const settleAt=nextGateMorningAt(state);
  g.box.push({noteId, from:note.from, itemId, qty:note.qty, placedAt:now, settleAt, isWish});
  if (note.kind==='first') {
    g.steps[note.from]={...(g.steps[note.from] || {}), step:1, at:now};
  }
  const msg=note.cat==='pet'
    ? `${note.from}에게 ${itemLabel} 하루 나들이를 약속했다 · 내일 아침 6시 정산`
    : `${note.from} 쪽지함에 ${itemLabel}을(를) 넣었다 · 내일 아침 6시에 전해진다`;
  pushGateLog(state, msg);
  return {ok:true, message:msg, isWish};
}

// 다음 아침 6시 전에 쪽지함에서 도로 꺼내기.
export function takeGateItem(state, noteId) {
  guardGate(state);
  const g=ensureGate(state);
  const idx=g?.box.findIndex(b=>b.noteId===noteId) ?? -1;
  if (idx<0) throw new Error('쪽지함에 들어 있는 물건이 없어.');
  const now=backyardMinutes(state.clock);
  const item=g.box[idx];
  if (item.settleAt <= now) {
    settleGateNotes(state);
    throw new Error('이미 아침 6시가 지나 전해졌어.');
  }
  g.box.splice(idx,1);
  if (!item.itemId.startsWith('pet:') && state.items) {
    state.items[item.itemId]=(state.items[item.itemId] || 0) + item.qty;
  }
  if (g.steps[item.from]?.step===1) {
    g.steps[item.from].step=0;
  }
  const label=item.itemId.startsWith('pet:') ? '멍냥이 나들이 약속' : gateItemName(item.itemId)+(item.qty>1 ? ` ×${item.qty}` : '');
  const msg=`쪽지함에서 ${label}을(를) 도로 꺼냈다.`;
  pushGateLog(state, msg);
  return {ok:true, message:msg};
}

// 답례 쪽지 확인하고 코르크판에서 내려두기.
export function dismissGateReply(state, noteId) {
  const g=ensureGate(state);
  if (!g) return {ok:false};
  const idx=g.board.findIndex(n=>n.id===noteId && (n.kind==='reply' || n.kind==='expired'));
  if (idx<0) return {ok:false};
  const [removed]=g.board.splice(idx,1);
  return {ok:true, message:`${removed.from}의 답례 쪽지를 수첩에 간직했다.`};
}

// ------------------------------------------------------------------ 찻상 차리기 · 계절 소품

export function setPorchTea(state, itemId) {
  guardGate(state);
  const g=ensureGate(state);
  if (!itemId) {
    g.tea={...(g.tea || {}), itemId:null, setAt:0};
    return {ok:true, message:'평상 찻상을 비웠다.'};
  }
  if (!isTeaTrayItem(itemId)) throw new Error('평상 찻상에는 차나 다과만 올릴 수 있어.');
  if ((state.items?.[itemId] || 0) <= 0) throw new Error('가방에 그 물건이 없어.');
  g.tea={...(g.tea || {}), itemId, setAt:backyardMinutes(state.clock)};
  const name=gateItemName(itemId);
  return {ok:true, message:`평상 찻상에 ${josa(name,'을','를')} 내어 두었다.`};
}

export function setPorchProp(state, propId) {
  guardGate(state);
  const g=ensureGate(state);
  const current=Array.isArray(g.tea?.props) ? g.tea.props[0] : g.tea?.prop;
  if (!propId) {
    g.tea={...(g.tea || {}), prop:null, props:[]};
    return {ok:true, message:'처마 장식을 치웠다.'};
  }
  const prop=PORCH_PROP_BY_ID.get(propId);
  if (!prop) throw new Error('없는 처마 소품이야.');
  // 하나만 건다: 걸린 것을 다시 누르면 치우고, 다른 것을 누르면 바꿔 건다.
  if (current===prop.id) {
    g.tea={...(g.tea || {}), prop:null, props:[]};
    return {ok:true, message:`${josa(prop.name,'을','를')} 치웠다.`};
  }
  g.tea={...(g.tea || {}), prop:prop.id, props:[prop.id]};
  return {ok:true, message:`평상에 ${josa(prop.name,'을','를')} 걸어 두었다.`};
}

// ------------------------------------------------------------------ 대문 방문 맞이하기 (보통 장면 턴 + 문맥 1줄)

export function waitingPorchGuests(state) {
  if (!yardOpen(state) || !canReceivePorchVisitHere(state)) return [];
  const g=gateOf(state);
  if (!g) return [];
  const party=new Set(travellingParty(state));
  const list=[];
  for (const [person,rec] of Object.entries(g.steps || {})) {
    if (rec?.step!==3) continue;
    if (party.has(person) || npcOnActivity(state,person)) continue;
    const entry=GATE_NOTE_BY_PERSON.get(person);
    if (!entry) continue;
    list.push({
      person,
      entry,
      visitUntil:rec.visitUntil ?? null,
      daysLeft:Number.isSafeInteger(rec.visitUntil) ? Math.max(0, rec.visitUntil - gateMorningDay(state)) : null,
      taste:rec.taste || entry.taste,
      rel:rec.rel || null,
    });
  }
  return list;
}

// 「평상으로 나가 맞이하기」 클릭 시 상태 정산 + 장면 선언문 반환.
export function startPorchVisit(state, person) {
  guardGate(state);
  if (!canReceivePorchVisitHere(state)) {
    throw new Error('0층이나 거처 도시에서만 평상 손님을 맞이할 수 있어.');
  }
  const g=ensureGate(state);
  const rec=g?.steps?.[person];
  if (!rec || rec.step!==3) throw new Error('지금 평상 앞에 기다리는 손님이 아니야.');
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const now=backyardMinutes(state.clock);

  // 찻상에 올려 둔 차가 가방에 아직 있으면 한 잔 대접 (소모 없이 향만 나누거나, 가방에 있으면 1개 대접).
  let teaName='';
  const teaId=g.tea?.itemId;
  if (teaId && (state.items?.[teaId] || 0) > 0) {
    teaName=gateItemName(teaId);
  }

  rec.step=4;
  rec.at=now;
  delete rec.visitUntil;

  appendGateSystemLog(
    state,
    `평상 방문 · 대문 앞에 찾아온 ${josa(person,'을','를')} 평상으로 맞이했다. 이제 트인 사이다.`,
    {person, kind:'visit', points:3, visitKey:'gate-visit:'+person}
  );
  pushGateLog(state, `${josa(person,'과','와')} 평상에서 이야기를 나누며 트인 사이가 되었다`);

  // narration.js가 이 한 턴에만 문맥 1줄을 실어 보내도록 최근 방문 기록을 남긴다.
  const declaration=teaName
    ? `뒤뜰 대문 앞으로 나가 기다리고 있던 ${josa(person,'을','를')} 평상으로 맞이해, 차려 둔 ${teaName} 한 잔을 건네며 인사를 나눈다.`
    : `뒤뜰 대문 앞으로 나가 기다리고 있던 ${josa(person,'을','를')} 평상으로 맞이해, 쪽지 부탁을 계기로 첫 사적인 인사를 나눈다.`;

  return {
    ok:true,
    person,
    declaration,
    visitLine:entry?.visitLine || '쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다.',
    teaName,
  };
}

// narration.js용 장면 문맥: 방금 맞이한 평상 방문 턴에만 한 줄을 넘긴다.
export function gatePromptContext(state) {
  const log=state?.log || [];
  const curTurn=state?.turn ?? 0;
  // 최근 몇 줄 안에서 현재 턴(또는 직전 턴)의 gateAction.kind==='visit' 영수증을 찾는다.
  for (let i=log.length-1; i>=0 && i>=log.length-8; i--) {
    const line=log[i];
    if (line?.role==='system' && line.gateAction?.kind==='visit') {
      const diff=curTurn - (line.turn ?? 0);
      if (diff >= 0 && diff <= 1) {
        const entry=GATE_NOTE_BY_PERSON.get(line.gateAction.person);
        return {
          person:line.gateAction.person,
          note:entry?.visitLine || '쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다.',
        };
      }
      break;
    }
  }
  return null;
}

// ------------------------------------------------------------------ 수첩 Ⅲ 인물 기록 · 배지 · 화면 뷰

export function gateDossierFor(state, person) {
  const rec=state?.tower?.yard?.gate?.steps?.[person];
  if (!rec) return null;
  const openBond=(rec.step ?? 0) >= 4;
  const taste=rec.taste ? {tag:rec.taste, label:TASTE_LABELS[rec.taste] || rec.taste} : null;
  const rel=rec.rel || null;
  const entry=GATE_NOTE_BY_PERSON.get(person);
  return {
    step:rec.step ?? 0,
    openBond,
    taste,
    rel,
    replyExcerpt:rec.step >= 2 ? (entry?.reply || '') : '',
  };
}

export function gateBadgeCount(state) {
  if (!yardOpen(state)) return 0;
  const g=gateOf(state);
  if (!g) return 0;
  const inBoxIds=new Set(g.box.map(b=>b.noteId));
  const openNotes=g.board.filter(n=>n.kind==='reply' || ((n.kind==='first' || n.kind==='again') && !inBoxIds.has(n.id))).length;
  const guests=waitingPorchGuests(state).length;
  return openNotes + guests;
}

export function matchingBagItems(state, category, wish=null) {
  if (category==='pet') {
    return catRoster(state)
      .filter(r=>r.owned)
      .map(r=>({
        id:'pet:'+r.id,
        name:r.name,
        count:1,
        isWish:r.duty==='lap' || r.species==='cat',
        isPet:true,
        sub:r.species==='dog' ? '강아지' : '고양이',
      }))
      .sort((a,b)=>Number(b.isWish)-Number(a.isWish));
  }
  const items=[];
  for (const [id,count] of Object.entries(state?.items || {})) {
    if (!(count > 0)) continue;
    if (!itemMatchesCategory(id,category)) continue;
    items.push({
      id,
      name:gateItemName(id),
      count,
      isWish:itemMatchesWish(id,wish),
      isPet:false,
    });
  }
  items.sort((a,b)=>(Number(b.isWish)-Number(a.isWish)) || (b.count - a.count) || a.name.localeCompare(b.name,'ko'));
  return items;
}

export function teaTrayBagItems(state) {
  const list=[];
  for (const [id,count] of Object.entries(state?.items || {})) {
    if (!(count > 0) || !isTeaTrayItem(id)) continue;
    list.push({id, name:gateItemName(id), count});
  }
  list.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  return list;
}

export function gateNotesView(state) {
  const g=gateOf(state) || initialGate();
  const now=state?.clock ? backyardMinutes(state.clock) : 0;
  const mDay=state?.clock ? gateMorningDay(state) : 0;
  const affinities=characterAffinities(state);
  const boxByNote=new Map(g.box.map(b=>[b.noteId,b]));
  const guests=waitingPorchGuests(state);

  const notes=g.board.map(n=>{
    const entry=GATE_NOTE_BY_PERSON.get(n.from);
    const boxed=boxByNote.get(n.id) || null;
    const cat=GATE_CATEGORIES[n.cat] || {label:n.cat};
    const bag=n.kind==='reply' || n.kind==='expired' ? [] : matchingBagItems(state, n.cat, n.kind==='first' ? entry?.wish : null);
    const canGive=!boxed && bag.some(it=>it.count >= n.qty);
    const body=n.kind==='reply' ? (n.replyText || entry?.reply || '')
      : n.kind==='again' ? (n.body || '')
      : n.cold ? (entry?.coldBody || entry?.body || '')
      : (entry?.body || '');
    return {
      ...n,
      paperSpec:GATE_PAPERS[n.paper] || GATE_PAPERS.notebook,
      catLabel:cat.label,
      wishLabel:n.kind==='first' ? (entry?.wish?.label || '') : '',
      body,
      boxed,
      bag,
      canGive,
      settleLeft:boxed ? Math.max(0, boxed.settleAt - now) : null,
      daysLeft:(n.kind==='first' || n.kind==='again') ? Math.max(0, GATE_EXPIRE_DAYS - (mDay - n.postedAt)) : null,
      rewardName:n.rewardItem ? gateItemName(n.rewardItem) : '',
      tasteLabel:n.revealTaste ? (TASTE_LABELS[n.revealTaste] || n.revealTaste) : '',
      affinity:affinities.get(n.from) || {score:0, stage:'얼굴만 아는 사이'},
    };
  });

  // 주고받은 사람 목록
  const people=Object.entries(g.steps || {}).map(([person,rec])=>{
    const aff=affinities.get(person) || {score:0, stage:'얼굴만 아는 사이'};
    const graduated=(aff.score ?? 0) >= 30;
    const stepLabel=graduated ? '동료 졸업'
      : rec.step>=4 ? '트인 사이'
      : rec.step===3 ? '평상 방문 대기'
      : rec.step===2 ? '답례 수령'
      : rec.step===1 ? '쪽지함 접수'
      : '부탁 진행';
    return {
      person,
      step:rec.step ?? 0,
      stepLabel,
      graduated,
      openBond:(rec.step ?? 0)>=4,
      score:aff.score ?? 0,
      stage:aff.stage || '얼굴만 아는 사이',
      tasteLabel:rec.taste ? (TASTE_LABELS[rec.taste] || rec.taste) : '',
      rel:rec.rel || null,
    };
  }).sort((a,b)=>(b.step - a.step) || (b.score - a.score) || a.person.localeCompare(b.person,'ko'));

  // 지금 할 일 한 줄 안내
  let guide='아침 6시마다 아직 가깝지 않은 이웃이 부탁 쪽지를 꽂아 둬.';
  if (guests.length) {
    guide=`${josa(guests[0].person,'이','가')} 평상에서 기다리고 있어 · 맞이하기를 눌러 첫 인사를 나눠 봐.`;
  } else if (notes.some(n=>n.kind==='reply')) {
    const rep=notes.find(n=>n.kind==='reply');
    guide=`${rep.from}의 답례 쪽지가 도착했어 · 코르크판에서 확인해 봐.`;
  } else if (notes.some(n=>n.canGive)) {
    const ready=notes.find(n=>n.canGive);
    guide=`${ready.from}의 부탁을 지금 바로 들어줄 수 있어 · 쪽지를 눌러 물건을 넣어 줘.`;
  } else if (g.box.length) {
    guide=`쪽지함에 ${g.box.length}건이 접수돼 있어 · 다음 아침 6시에 전해지고 답례가 와.`;
  } else if (notes.length) {
    guide=`코르크판에 부탁 쪽지 ${notes.length}장이 꽂혀 있어 · 물건이 모이면 쪽지함에 넣어 줘.`;
  }

  return {
    open:yardOpen(state),
    block:yardBlock(state),
    atPorchPlace:canReceivePorchVisitHere(state),
    guests,
    notes,
    boxCount:g.box.length,
    people,
    log:g.log || [],
    tea:{
      itemId:g.tea?.itemId || null,
      itemName:g.tea?.itemId ? gateItemName(g.tea.itemId) : '',
      prop:g.tea?.prop || null,
      propSpec:g.tea?.prop ? (PORCH_PROP_BY_ID.get(g.tea.prop) || null) : null,
      props:(Array.isArray(g.tea?.props) ? g.tea.props : (g.tea?.prop ? [g.tea.prop] : [])).filter(id=>PORCH_PROP_BY_ID.has(id)).slice(0,1),
      propSpecs:PORCH_PROPS.filter(p=>(Array.isArray(g.tea?.props) ? g.tea.props : (g.tea?.prop ? [g.tea.prop] : [])).slice(0,1).includes(p.id)),
      bag:teaTrayBagItems(state),
    },
    guide,
    badge:gateBadgeCount(state),
  };
}
