// 뒤뜰 8번째 갈피 「별채」 핵심 규칙.
// 연인 · 약혼자 · 부부 관계인 인물이 한 명 이상일 때만 해금된다(미해금 시 탭 자체를 숨긴다).
// 꾸미기 · 일상(차/벽난로) · 메모는 턴·게임 시간·모델 호출 0. 장면 열기만 보통 장면 턴 + 문맥 1줄.
import {
  ANNEX_MEMO_MAX_LEN,
  ANNEX_MEMORY_LIMIT,
  ANNEX_PROP_BY_ID,
  ANNEX_PROPS,
  ANNEX_ROUTINE_BY_ID,
  ANNEX_ROUTINES,
  ANNEX_SLOT_SET,
  ANNEX_SLOTS,
  ROMANTIC_STAGE_SET,
  initialAnnex,
  restoreAnnex,
} from './annex-data.js';
import {characterAffinities} from './affinity.js';
import {giftHistoryForPerson} from './gift-system.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {isAtHomeCity} from './home-city.js';
import {labOpen,yardBlock,yardOpen} from './yard.js';
import {adventureDay,worldTime,worldWeather} from './world-clock.js';

export {
  ANNEX_MEMO_MAX_LEN,
  ANNEX_PROPS,
  ANNEX_ROUTINES,
  ANNEX_SLOTS,
  ROMANTIC_STAGES,
} from './annex-data.js';

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);

// 뒤뜰 스프라이트가 등록된 고정 인물(characters.json과 일치). 없는 인물은 픽셀 이름 말풍선으로 표시한다.
const ANNEX_SPRITE_BY_NAME = Object.freeze({
  '사현서':'./assets/yard/character/npc-02.png',
});

function annexOf(state) {
  return state?.tower?.yard?.annex || null;
}

function ensureAnnex(state) {
  const yard=state?.tower?.yard;
  if (!plain(yard)) return null;
  restoreAnnex(yard);
  return yard.annex;
}

// ------------------------------------------------------------------ 연인 · 해금 판정

export function romanticPartners(state) {
  if (!state) return [];
  const affinities=characterAffinities(state);
  const list=[];
  for (const [name,rec] of affinities.entries()) {
    const stage=rec?.confirmed || rec?.stage || '';
    if (!ROMANTIC_STAGE_SET.has(stage)) continue;
    list.push({
      name,
      stage,
      score:rec?.score ?? 0,
      daysTogether:romanticDaysTogether(state, name),
      sprite:ANNEX_SPRITE_BY_NAME[name] || null,
    });
  }
  const rank={부부:3, 약혼자:2, 연인:1};
  list.sort((a,b)=>((rank[b.stage]||0)-(rank[a.stage]||0)) || (b.score - a.score) || a.name.localeCompare(b.name,'ko'));
  return list;
}

// 미해금 상태에는 별채 탭이 아예 보이지 않는다.
export function annexOpen(state) {
  return yardOpen(state) && romanticPartners(state).length > 0;
}

function romanticDaysTogether(state, name) {
  const today=state?.clock ? adventureDay(state.clock) : 1;
  let startDay=null;
  for (const line of state?.log || []) {
    if (line?.role!=='system') continue;
    const hitGift=line.giftAction?.person===name && ROMANTIC_STAGE_SET.has(line.giftAction.relationSet);
    const hitRp=line.rpChange?.person===name && line.rpChange.field==='relationship' && ROMANTIC_STAGE_SET.has(line.rpChange.value);
    if (!hitGift && !hitRp) continue;
    const d=Number.isInteger(line.giftAction?.day) ? line.giftAction.day
      : Number.isInteger(line.day) ? line.day : 1;
    if (startDay===null || d < startDay) startDay=d;
  }
  if (startDay===null) return 1;
  return Math.max(1, today - startDay + 1);
}

export function activeAnnexPartner(state) {
  const partners=romanticPartners(state);
  if (!partners.length) return null;
  const saved=annexOf(state)?.partner;
  return partners.find(p=>p.name===saved) || partners[0];
}

// ------------------------------------------------------------------ 시간대 맵 · 소품 해금

export function annexTimeOfDay(state) {
  const time=state?.clock ? worldTime(state) : {hour:18, period:'저녁'};
  const weather=state?.clock ? worldWeather(state) : '';
  const rainy=/비|소나기|폭우|뇌우/u.test(String(weather || ''));
  if (rainy || time.hour >= 21 || time.hour < 6) {
    return {id:'night-rain', file:'annex-night-rain.png', label:rainy ? '비 오는 별채' : '밤의 별채'};
  }
  if (time.hour >= 17 && time.hour < 21) {
    return {id:'sunset', file:'annex-sunset.png', label:'노을 지는 별채'};
  }
  return {id:'morning', file:'annex-morning.png', label:'아침 햇살 별채'};
}

export function annexPropUnlocked(state, prop, partner=null) {
  if (!prop) return false;
  const a=annexOf(state) || initialAnnex();
  const p=partner || activeAnnexPartner(state);
  switch (prop.unlock) {
    case 'base': return true;
    case 'routine1': return (a.routineCount || 0) >= 1 || p?.stage==='약혼자' || p?.stage==='부부';
    case 'sailport': return Boolean(state?.visited?.includes('sailport'));
    case 'garden': return Boolean((state?.tower?.yard?.seen?.length || 0) >= 1 || (state?.items?.['item.gift.wildflower'] || 0) > 0);
    case 'days3': return (p?.daysTogether || 1) >= 3 || (a.routineCount || 0) >= 2;
    case 'lab': return labOpen(state);
    case 'token': return Boolean(p && giftHistoryForPerson(state, p.name).tokens.length > 0);
    default: return true;
  }
}

export function annexBadgeCount(state) {
  if (!annexOpen(state)) return 0;
  const a=annexOf(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  return (a?.lastRoutineDay ?? -1) < today ? 1 : 0;
}

export function canEnterAnnexSceneHere(state) {
  return atBackyard(state) || isAtHomeCity(state);
}

// ------------------------------------------------------------------ 행동 (꾸미기 · 연인 전환 · 오늘의 일상 · 메모 · 장면 열기)

function guardAnnex(state) {
  if (!annexOpen(state)) throw new Error('연인 이상의 인연이 맺어진 뒤에 별채가 열려.');
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}

function appendMemory(a, {day, partner, kind, text}) {
  const id=`ax-${day}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
  a.memories.unshift({id, day, partner, kind, text:String(text).slice(0,240)});
  a.memories.length=Math.min(a.memories.length, ANNEX_MEMORY_LIMIT);
}

export function selectAnnexPartner(state, name) {
  if (!annexOpen(state)) throw new Error('별채가 아직 열리지 않았어.');
  const partners=romanticPartners(state);
  if (!partners.some(p=>p.name===name)) throw new Error('별채에 함께할 수 있는 연인이 아니야.');
  const a=ensureAnnex(state);
  a.partner=name;
  return {ok:true, message:`${name}과의 별채로 전환했다.`};
}

export function placeAnnexProp(state, slotId, propId) {
  guardAnnex(state);
  if (!ANNEX_SLOT_SET.has(slotId)) throw new Error('없는 꾸미기 자리야.');
  const a=ensureAnnex(state);
  if (!propId) {
    a.slots[slotId]=null;
    const slot=ANNEX_SLOTS.find(s=>s.id===slotId);
    return {ok:true, message:`${slot?.label || slotId} 자리를 비웠다.`};
  }
  const prop=ANNEX_PROP_BY_ID.get(propId);
  if (!prop) throw new Error('없는 별채 소품이야.');
  if (!annexPropUnlocked(state, prop)) throw new Error(`아직 해금되지 않은 소품이야 (${prop.unlockLabel}).`);
  // 같은 소품이 다른 슬롯에 이미 놓여 있으면 자리를 옮긴다.
  for (const key of Object.keys(a.slots)) {
    if (a.slots[key]===propId) a.slots[key]=null;
  }
  a.slots[slotId]=propId;
  const slot=ANNEX_SLOTS.find(s=>s.id===slotId);
  return {ok:true, message:`${slot?.label || slotId}에 ${josa(prop.name,'을','를')} 놓았다.`};
}

// 오늘의 일상 (차 한 잔 / 벽난로 앞 이야기): 하루 1회 +2 호감, 턴·시간·모델 호출 0.
export function doAnnexRoutine(state, routineId) {
  guardAnnex(state);
  if (routineId!=='tea' && routineId!=='hearth') throw new Error('선택할 수 없는 별채 일상이야.');
  const partner=activeAnnexPartner(state);
  if (!partner) throw new Error('함께할 연인이 없어.');
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if (a.lastRoutineDay >= today) throw new Error('오늘의 별채 일상은 이미 마쳤어. 내일 다시 나눠 보자.');

  const spec=ANNEX_ROUTINE_BY_ID.get(routineId);
  const memText=spec.memoryLine(partner.name);

  a.lastRoutineDay=today;
  a.lastRoutineId=routineId;
  a.routineCount=(a.routineCount || 0) + 1;
  appendMemory(a, {day:today, partner:partner.name, kind:routineId, text:memText});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`별채 일상 · ${memText}`,
      annexAction:{person:partner.name, kind:routineId, points:2, day:today},
    });
  }

  return {ok:true, message:`${partner.name}과(와) ${spec.label} 완료 · 호감 +2`, partner:partner.name};
}

// 별채에서 직접 장면 턴 시작 (보통 장면 턴 + 문맥 1줄, 새 모델 호출 경로 없음).
export function startAnnexScene(state) {
  guardAnnex(state);
  if (!canEnterAnnexSceneHere(state)) {
    throw new Error('0층이나 거처 도시에서만 별채 장면으로 들어갈 수 있어.');
  }
  const partner=activeAnnexPartner(state);
  if (!partner) throw new Error('함께할 연인이 없어.');
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);

  const placedNames=Object.values(a.slots || {})
    .filter(Boolean)
    .map(id=>ANNEX_PROP_BY_ID.get(id)?.name)
    .filter(Boolean)
    .slice(0,3);
  const decorNote=placedNames.length ? `방 안에는 ${placedNames.join(', ')} 등이 놓여 있다.` : '';

  const awardedToday=a.lastRoutineDay < today;
  if (awardedToday) {
    a.lastRoutineDay=today;
    a.lastRoutineId='scene';
    a.routineCount=(a.routineCount || 0) + 1;
  }
  appendMemory(a, {day:today, partner:partner.name, kind:'scene', text:ANNEX_ROUTINE_BY_ID.get('scene').memoryLine(partner.name)});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-scene-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`별채 시간 · ${josa(partner.name,'과','와')} ${tod.label}에서 단둘이 마주 앉았다.`,
      annexAction:{person:partner.name, kind:'scene', points:awardedToday ? 2 : 0, day:today},
    });
  }

  const declaration=`뒤뜰 한켠의 ${tod.label}로 들어가 ${josa(partner.name,'과','와')} 나란히 앉아 둘만의 조용한 시간을 보낸다.`;
  const note=`뒤뜰 별채(${tod.label})에서 ${partner.stage} ${josa(partner.name,'과','와')} 단둘이 보내는 아늑한 시간이다.${decorNote ? ' '+decorNote : ''}`;
  return {ok:true, partner:partner.name, declaration, note};
}

// 기억 서랍에 직접 한 줄 메모 남기기 (0턴 · 로컬 저장).
export function addAnnexMemo(state, rawText) {
  if (!annexOpen(state)) throw new Error('별채가 아직 열리지 않았어.');
  const text=String(rawText || '').replace(/\s+/gu,' ').trim();
  if (!text) throw new Error('기억 서랍에 남길 한 줄을 적어 줘.');
  if (text.length > ANNEX_MEMO_MAX_LEN) throw new Error(`메모는 ${ANNEX_MEMO_MAX_LEN}자 안으로 적어 줘.`);
  const partner=activeAnnexPartner(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  appendMemory(a, {day:today, partner:partner.name, kind:'memo', text});
  return {ok:true, message:'기억 서랍에 오늘의 한 줄을 남겼다.'};
}

// narration.js용 장면 문맥: 방금 연 별채 장면 턴에만 한 줄을 넘긴다.
export function annexPromptContext(state) {
  const log=state?.log || [];
  const curTurn=state?.turn ?? 0;
  for (let i=log.length-1; i>=0 && i>=log.length-8; i--) {
    const line=log[i];
    if (line?.role==='system' && line.annexAction?.kind==='scene') {
      const diff=curTurn - (line.turn ?? 0);
      if (diff >= 0 && diff <= 1) {
        const tod=annexTimeOfDay(state);
        return {
          person:line.annexAction.person,
          note:`뒤뜰 별채(${tod.label})에서 연인 ${josa(line.annexAction.person,'과','와')} 단둘이 보내는 아늑한 시간이다.`,
        };
      }
      break;
    }
  }
  return null;
}

// ------------------------------------------------------------------ 화면 뷰

export function annexViewData(state) {
  const open=annexOpen(state);
  if (!open) return {open:false, partners:[], partner:null};
  const partners=romanticPartners(state);
  const partner=activeAnnexPartner(state);
  const a=annexOf(state) || initialAnnex();
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);
  const giftHistory=giftHistoryForPerson(state, partner.name);

  // 방석에 쉴 반려동물 1마리 (고양이 우선, 없으면 강아지)
  const ownedPets=catRoster(state).filter(r=>r.owned);
  const pet=ownedPets.find(r=>r.species==='cat') || ownedPets[0] || null;

  const slots=ANNEX_SLOTS.map(s=>{
    const propId=a.slots?.[s.id] || null;
    const prop=propId ? ANNEX_PROP_BY_ID.get(propId) || null : null;
    return {...s, propId, prop};
  });
  const props=ANNEX_PROPS.map(p=>({
    ...p,
    unlocked:annexPropUnlocked(state, p, partner),
    placedIn:Object.entries(a.slots || {}).find(([,val])=>val===p.id)?.[0] || null,
  }));

  const memories=(a.memories || []).filter(m=>m.partner===partner.name);

  return {
    open:true,
    block:yardBlock(state),
    atAnnexPlace:canEnterAnnexSceneHere(state),
    partners,
    partner,
    playerSprite:typeof state?.player?.yardSprite==='string' && state.player.yardSprite ? state.player.yardSprite : null,
    pet,
    tod,
    slots,
    props,
    routineDoneToday:(a.lastRoutineDay ?? -1) >= today,
    lastRoutineId:a.lastRoutineId || null,
    routineCount:a.routineCount || 0,
    tokens:giftHistory.tokens || [],
    memories,
    badge:annexBadgeCount(state),
  };
}
