// 안채 「별채」 핵심 규칙 (B안 구현 · 10층 공략 + 마을 거처 정착 시 해금).
export const ANNEX_ENABLED = true;
// 10층 완료 + 거처 정착 시 열리며, 미해금 시 탭 자체를 숨긴다.
// 꾸미기 · 시간대 감상 · 오늘의 일상(3택 1) · 메모는 턴·게임 시간·모델 호출 0.
// 「별채에서 장면 RP 이어가기」만 보통 장면 턴 + 배치 소품/일상 문맥 1줄.
import {
  ANNEX_MEMO_MAX_LEN,
  ANNEX_MEMORY_LIMIT,
  ANNEX_PROP_BY_ID,
  ANNEX_PROPS,
  ANNEX_ROUTINE_BY_ID,
  ANNEX_ROUTINES,
  ANNEX_SLOT_BY_ID,
  ANNEX_SLOTS,
  ANNEX_TIME_MODES,
  ROMANTIC_STAGE_RANK,
  ROMANTIC_STAGE_SET,
  annexQuoteFor,
  annexTableItemName,
  initialAnnex,
  isAnnexTableItem,
  restoreAnnex,
} from './annex-data.js';
import {characterAffinities} from './affinity.js';
import {giftHistoryForPerson} from './gift-system.js';
import {kitchenDishByItem,kitchenIconPath,kitchenQualityOf} from './kitchen-data.js';
import {changePlayResource,playResource} from './play-resources.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {homeCityId,homeCitySpec,homeDwellingName,isAtHomeCity} from './home-city.js';
import {labOpen,yardBlock,yardOpen} from './yard.js';
import {adventureDay,worldTime,worldWeather} from './world-clock.js';

export {
  ANNEX_MEMO_MAX_LEN,
  ANNEX_PROPS,
  ANNEX_ROUTINES,
  ANNEX_SLOTS,
  ANNEX_TIME_MODES,
  ROMANTIC_STAGES,
} from './annex-data.js';

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);

const ANNEX_SPRITE_BY_NAME = Object.freeze({
  '사현서':'./assets/yard/character/npc-02.png',
});

const FIBER_CHECK_IDS = new Set([
  'item.ranch.wool.white','item.ranch.wool.lightbrown','item.ranch.wool.brown','item.ranch.wool.grey','item.ranch.wool.black',
  'item.ranch.cloth.white','item.ranch.cloth.lightbrown','item.ranch.cloth.brown','item.ranch.cloth.grey','item.ranch.cloth.black',
  'item.ranch.wool-yarn','item.ranch.wool-blanket','item.ranch.rabbit-fur','item.ranch.rabbit-shawl',
]);

function annexOf(state) {
  return state?.tower?.yard?.annex || null;
}

function ensureAnnex(state) {
  const yard=state?.tower?.yard;
  if (!plain(yard)) return null;
  restoreAnnex(yard);
  return yard.annex;
}

// ------------------------------------------------------------------ 연인 · 연대기 · 해금 판정

function stageMilestoneDays(state, name) {
  const days={연인:null, 약혼자:null, 부부:null};
  for (const line of state?.log || []) {
    if (line?.role!=='system') continue;
    const setStage=line.giftAction?.person===name && ROMANTIC_STAGE_SET.has(line.giftAction.relationSet)
      ? line.giftAction.relationSet
      : line.rpChange?.person===name && line.rpChange.field==='relationship' && ROMANTIC_STAGE_SET.has(line.rpChange.value)
        ? line.rpChange.value
        : null;
    if (!setStage) continue;
    const d=Number.isInteger(line.giftAction?.day) ? line.giftAction.day
      : Number.isInteger(line.day) ? line.day : 1;
    if (days[setStage]===null || d < days[setStage]) days[setStage]=d;
  }
  return days;
}

export function romanticPartners(state) {
  if (!state) return [];
  const affinities=characterAffinities(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const list=[];
  for (const [name,rec] of affinities.entries()) {
    const stage=rec?.confirmed || rec?.stage || '';
    if (!ROMANTIC_STAGE_SET.has(stage)) continue;
    const milestones=stageMilestoneDays(state, name);
    const earliest=Object.values(milestones).filter(Number.isInteger).sort((a,b)=>a-b)[0] ?? today;
    list.push({
      name,
      stage,
      rank:ROMANTIC_STAGE_RANK[stage] || 1,
      score:rec?.score ?? 0,
      daysTogether:Math.max(1, today - earliest + 1),
      milestones,
      quote:annexQuoteFor(name, stage),
      sprite:ANNEX_SPRITE_BY_NAME[name] || null,
    });
  }
  list.sort((a,b)=>(b.rank - a.rank) || (b.score - a.score) || a.name.localeCompare(b.name,'ko'));
  return list;
}

// 미해금 상태(10층 미완료 또는 정착한 거처 없음) 시 별채 탭이 보이지 않는다.
export function annexOpen(state) {
  return ANNEX_ENABLED && yardOpen(state) && Boolean(homeCityId(state));
}

export function activeAnnexPartner(state) {
  const partners=romanticPartners(state);
  if (!partners.length) return null;
  const saved=annexOf(state)?.partner;
  return partners.find(p=>p.name===saved) || partners[0];
}

// ------------------------------------------------------------------ 시간대 맵 · 소품 해금 · 서약 준비

const TOD_META = Object.freeze({
  morning:     {id:'morning',    file:'annex-morning.png',    label:'아침',   title:'아침 햇살 별채'},
  sunset:      {id:'sunset',     file:'annex-sunset.png',     label:'노을',   title:'노을 지는 별채'},
  'night-rain':{id:'night-rain', file:'annex-night-rain.png', label:'밤·비', title:'밤·비 내리는 별채'},
});

export function annexTimeOfDay(state) {
  const override=annexOf(state)?.timeOverride;
  if (override && TOD_META[override]) return {...TOD_META[override], isOverride:true};
  const time=state?.clock ? worldTime(state) : {period:'저녁'};
  const weather=state?.clock ? worldWeather(state) : null;
  if (weather?.id==='rain' || time.period==='밤') return {...TOD_META['night-rain'], isOverride:false};
  if (time.period==='저녁') return {...TOD_META.sunset, isOverride:false};
  return {...TOD_META.morning, isOverride:false};
}

export function annexPropUnlocked(state, prop, partner=null) {
  if (!prop) return false;
  const a=annexOf(state) || initialAnnex();
  const p=partner || activeAnnexPartner(state);
  switch (prop.unlock) {
    case 'base': return true;
    case 'sailport': return Boolean(state?.visited?.includes('sailport'));
    case 'garden': return Boolean((state?.tower?.yard?.seen?.length || 0) >= 1 || (state?.items?.['item.gift.wildflower'] || 0) > 0);
    case 'lab': return labOpen(state);
    case 'token': return Boolean(p && giftHistoryForPerson(state, p.name).tokens.length > 0);
    default: return true;
  }
}

function nextMilestoneDay(days) {
  const marks=[30, 50, 100, 200, 300, 365];
  for (const m of marks) if (days < m) return m;
  return Math.ceil((days + 1) / 100) * 100;
}

function vowPreparationChecklist(state) {
  const items=state?.items || {};
  let hasStarDish=false;
  let hasFiber=false;
  let hasFlora=false;
  for (const [id,cnt] of Object.entries(items)) {
    if (!(cnt > 0)) continue;
    if (kitchenDishByItem.has(id) && kitchenQualityOf(id) >= 2) hasStarDish=true;
    if (FIBER_CHECK_IDS.has(id)) hasFiber=true;
    if (id.startsWith('item.yard.ripe.') || id==='item.gift.wildflower' || id==='item.yard.crop.z19') hasFlora=true;
  }
  const hasGarden=(state?.tower?.yard?.seen?.length || 0) >= 1;
  return [
    {id:'dish',  label:'주방 ★★ 특식 준비', ok:hasStarDish},
    {id:'fiber', label:'목장 양모 · 옷감 마련', ok:hasFiber},
    {id:'flora', label:'텃밭 제철 수확 · 꽃 다발', ok:hasFlora || hasGarden},
  ];
}

// 둘만의 탁자 슬롯에 놓을 수 있는 가방 내 주방 요리·다과 목록.
function tableBagDishes(state) {
  const list=[];
  for (const [id,count] of Object.entries(state?.items || {})) {
    if (!(count > 0)) continue;
    const dish=kitchenDishByItem.get(id);
    if (!dish) continue;
    const q=kitchenQualityOf(id);
    list.push({
      id,
      name:annexTableItemName(id),
      sub:`주방 특식 · 보유 ${count}개`,
      iconSrc:kitchenIconPath(dish.icon),
      isKitchen:true,
      quality:q,
      unlocked:true,
    });
  }
  list.sort((a,b)=>(b.quality - a.quality) || a.name.localeCompare(b.name,'ko'));
  return list.slice(0,8);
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

// ------------------------------------------------------------------ 행동 (시간대 · 꾸미기 · 연인 전환 · 오늘의 일상 · 메모 · 장면 열기)

function guardAnnex(state) {
  if (!annexOpen(state)) throw new Error('10층 공략과 마을 거처 정착을 마친 뒤에 별채가 열려.');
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

export function setAnnexTimeOverride(state, mode) {
  if (!annexOpen(state)) throw new Error('별채가 아직 열리지 않았어.');
  const a=ensureAnnex(state);
  if (!mode || mode==='auto') {
    a.timeOverride=null;
    return {ok:true, message:'별채 조명을 현재 시각에 맞췄다.'};
  }
  if (!ANNEX_TIME_MODES.includes(mode)) throw new Error('알 수 없는 별채 시간대야.');
  a.timeOverride=mode;
  return {ok:true, message:`${TOD_META[mode].title} 분위기로 바꿨다.`};
}

export function placeAnnexProp(state, slotId, itemId) {
  guardAnnex(state);
  const slot=ANNEX_SLOT_BY_ID.get(slotId);
  if (!slot) throw new Error('없는 꾸미기 자리야.');
  const partner=activeAnnexPartner(state);
  if ((partner?.rank || 1) < slot.minRank) {
    const need=slot.minRank===2 ? '약혼자' : '부부';
    throw new Error(`이 자리는 ${need} 단계에서 열려.`);
  }
  const a=ensureAnnex(state);
  if (!itemId) {
    a.slots[slotId]=null;
    return {ok:true, message:`${slot.label} 자리를 비웠다.`};
  }
  const prop=ANNEX_PROP_BY_ID.get(itemId);
  if (prop) {
    if (!annexPropUnlocked(state, prop, partner)) throw new Error(`아직 해금되지 않은 소품이야 (${prop.unlockLabel}).`);
    for (const key of Object.keys(a.slots)) {
      if (a.slots[key]===itemId) a.slots[key]=null;
    }
    a.slots[slotId]=itemId;
    return {ok:true, message:`${slot.label}에 ${josa(prop.name,'을','를')} 놓았다.`};
  }
  if (slotId==='table' && isAnnexTableItem(itemId)) {
    if (!((state.items?.[itemId] || 0) > 0)) throw new Error('가방에 그 요리가 없어.');
    a.slots[slotId]=itemId;
    return {ok:true, message:`둘만의 탁자에 ${josa(annexTableItemName(itemId),'을','를')} 올려 두었다.`};
  }
  throw new Error('이 자리에 놓을 수 없는 물건이야.');
}

// 오늘의 휴식·일상 3택 1 (하루 1회, 0턴·0시간·0호출).
export function doAnnexRoutine(state, routineId) {
  guardAnnex(state);
  const spec=ANNEX_ROUTINE_BY_ID.get(routineId);
  if (!spec) throw new Error('선택할 수 없는 별채 일상이야.');
  const partner=activeAnnexPartner(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if (a.lastRoutineDay >= today) throw new Error(partner ? '오늘의 둘만의 시간은 이미 마쳤어. 내일 다시 함께하자.' : '오늘의 휴식 시간은 이미 마쳤어. 내일 다시 쉬어 가자.');

  let extraNote='';
  let sharedDish='';
  if (routineId==='tea') {
    const hp=playResource(state,'hp'), mp=playResource(state,'mp');
    const hpGain=hp.maximum ? changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum*0.1))) : 0;
    const mpGain=mp.maximum ? changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum*0.1))) : 0;
    const parts=[hpGain ? `HP +${hpGain}` : '', mpGain ? `MP +${mpGain}` : ''].filter(Boolean);
    if (parts.length) extraNote=' · '+parts.join(' ');
  } else if (routineId==='gear') {
    a.focusBuffDay=today;
    extraNote=' · 오늘의 집중 +1';
  } else if (routineId==='meal') {
    const tableId=a.slots?.table;
    if (tableId && kitchenDishByItem.has(tableId)) sharedDish=annexTableItemName(tableId);
    const hp=playResource(state,'hp');
    const hpGain=hp.maximum ? changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum*0.15))) : 0;
    if (hpGain) extraNote=` · HP +${hpGain}`;
  }

  const partnerName=partner?.name || '';
  const memText=spec.memoryLine(partnerName, sharedDish);
  a.lastRoutineDay=today;
  a.lastRoutineId=routineId;
  a.routineCount=(a.routineCount || 0) + 1;
  appendMemory(a, {day:today, partner:partnerName, kind:routineId, text:memText});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`별채 일상 · ${memText}`,
      annexAction:{person:partnerName, kind:routineId, points:partner ? 2 : 0, day:today},
    });
  }

  const label=partner ? spec.label : (routineId==='gear' ? '장비 손질하기' : spec.label);
  const message=partner
    ? `${partner.name}과(와) ${label} 완료 · 호감 +2${extraNote}`
    : `${label} 완료${extraNote}`;
  return {ok:true, message, partner:partnerName || null};
}

// 「별채에서 장면 RP 이어가기 →」: 보통 장면 턴 + 현재 배치 소품·오늘 일상 문맥 1줄.
export function startAnnexScene(state) {
  guardAnnex(state);
  if (!canEnterAnnexSceneHere(state)) {
    throw new Error('0층이나 거처 도시에서만 별채 장면으로 이어갈 수 있어.');
  }
  const partner=activeAnnexPartner(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);

  const placedNames=Object.values(a.slots || {})
    .filter(Boolean)
    .map(id=>annexTableItemName(id))
    .filter(Boolean)
    .slice(0,3);
  const routineSpec=a.lastRoutineDay===today && a.lastRoutineId ? ANNEX_ROUTINE_BY_ID.get(a.lastRoutineId) : null;
  const partnerName=partner?.name || '';
  const ctxParts=[
    partner
      ? `안채 별채(${tod.title})에서 ${partner.stage} ${josa(partner.name,'과','와')} 단둘이 보내는 아늑한 시간이다.`
      : `안채 별채(${tod.title})에서 조용히 숨을 고르며 보내는 나만의 아늑한 시간이다.`,
    placedNames.length ? `방 안에는 ${placedNames.join(', ')} 등이 놓여 있다.` : '',
    routineSpec ? `오늘 「${routineSpec.label}」 시간을 보냈다.` : '',
  ].filter(Boolean);

  appendMemory(a, {
    day:today,
    partner:partnerName,
    kind:'scene',
    text:partner
      ? `별채(${tod.title})에서 ${partner.name}과(와) 단둘이 마주 앉아 깊은 이야기를 나누었다.`
      : `별채(${tod.title})에서 조용히 쉬며 여정을 돌아보았다.`,
  });

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-scene-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:partner
        ? `별채 시간 · ${josa(partner.name,'과','와')} ${tod.title}에서 단둘이 마주 앉았다.`
        : `별채 시간 · ${tod.title}에서 조용히 휴식을 취했다.`,
      annexAction:{person:partnerName, kind:'scene', points:0, day:today, note:ctxParts.join(' ')},
    });
  }

  const declaration=partner
    ? `안채의 ${tod.title}로 들어가 ${josa(partner.name,'과','와')} 나란히 앉아 둘만의 조용한 시간을 이어간다.`
    : `안채의 ${tod.title}로 들어가 조용히 나만의 시간을 보낸다.`;
  return {ok:true, partner:partnerName || null, declaration, note:ctxParts.join(' ')};
}

export function addAnnexMemo(state, rawText) {
  if (!annexOpen(state)) throw new Error('별채가 아직 열리지 않았어.');
  const text=String(rawText || '').replace(/\s+/gu,' ').trim();
  if (!text) throw new Error('기억 서랍에 남길 한 줄을 적어 줘.');
  if (text.length > ANNEX_MEMO_MAX_LEN) throw new Error(`메모는 ${ANNEX_MEMO_MAX_LEN}자 안으로 적어 줘.`);
  const partner=activeAnnexPartner(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  appendMemory(a, {day:today, partner:partner?.name || '', kind:'memo', text});
  return {ok:true, message:partner ? '둘만의 기록에 한 줄을 남겼다.' : '방 기록에 한 줄을 남겼다.'};
}

// narration.js용 장면 문맥: 방금 연 별채 장면 턴에만 한 줄을 넘긴다.
export function annexPromptContext(state) {
  if (!ANNEX_ENABLED) return null;
  const log=state?.log || [];
  const curTurn=state?.turn ?? 0;
  for (let i=log.length-1; i>=0 && i>=log.length-8; i--) {
    const line=log[i];
    if (line?.role==='system' && line.annexAction?.kind==='scene') {
      const diff=curTurn - (line.turn ?? 0);
      if (diff >= 0 && diff <= 1) {
        const tod=annexTimeOfDay(state);
        const who=line.annexAction.person || '';
        return {
          person:who || null,
          note:line.annexAction.note || (who
            ? `안채 별채(${tod.title})에서 연인 ${josa(who,'과','와')} 단둘이 보내는 아늑한 시간이다.`
            : `안채 별채(${tod.title})에서 조용히 보내는 나만의 아늑한 시간이다.`),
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
  if (!open) return {open:false, partners:[], partner:null, homeCity:null};
  const homeId=homeCityId(state);
  const spec=homeCitySpec(state);
  const homeCity={id:homeId, name:spec?.cityName || '', dwelling:homeDwellingName(state, spec) || '내 거처'};
  const partners=romanticPartners(state);
  const partner=activeAnnexPartner(state);
  const effectiveRank=partner?.rank || 1;
  const raw=annexOf(state) || initialAnnex();
  const a={...initialAnnex(), ...raw, slots:{...initialAnnex().slots, ...(raw.slots || {})}};
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);
  const giftHistory=partner ? giftHistoryForPerson(state, partner.name) : {tokens:[]};

  const ownedPets=catRoster(state).filter(r=>r.owned);
  const pet=ownedPets.find(r=>r.species==='cat') || ownedPets[0] || null;
  const bagDishes=tableBagDishes(state);

  const slots=ANNEX_SLOTS.map(s=>{
    const locked=effectiveRank < s.minRank;
    const itemId=locked ? null : (a.slots?.[s.id] || null);
    const prop=itemId ? ANNEX_PROP_BY_ID.get(itemId) || null : null;
    const dish=itemId && !prop ? kitchenDishByItem.get(itemId) || null : null;
    const itemName=itemId ? annexTableItemName(itemId) : '';
    // 이 슬롯의 서랍 아이템 목록
    const slotProps=ANNEX_PROPS.filter(p=>p.slots.includes(s.id)).map(p=>({
      id:p.id,
      name:p.name,
      sub:p.note,
      file:p.file,
      isKitchen:false,
      unlocked:annexPropUnlocked(state, p, partner),
      unlockLabel:p.unlockLabel,
    }));
    const items=s.id==='table' ? [...bagDishes, ...slotProps] : slotProps;
    return {...s, locked, itemId, itemName, prop, dish, items};
  });

  const timeline=[
    {rank:1, stage:'연인',   desc:'창틀·선반·탁자', day:partner?.milestones?.연인 ?? null},
    {rank:2, stage:'약혼자', desc:'벽면 액자·서약판', day:partner?.milestones?.약혼자 ?? null},
    {rank:3, stage:'부부',   desc:'벽난로·러그 완성', day:partner?.milestones?.부부 ?? null},
  ].map(step=>({
    ...step,
    reached:Boolean(partner && partner.rank >= step.rank),
    dayText:partner && partner.rank >= step.rank ? (step.day ? `${step.day}일차` : '달성') : '미도달',
  }));

  const memories=(a.memories || []).filter(m=>partner ? m.partner===partner.name : !m.partner);

  return {
    open:true,
    homeCity,
    block:yardBlock(state),
    atAnnexPlace:canEnterAnnexSceneHere(state),
    partners,
    partner,
    playerSprite:typeof state?.player?.yardSprite==='string' && state.player.yardSprite ? state.player.yardSprite : null,
    pet,
    tod,
    timeModes:[
      {id:'morning', label:'아침'},
      {id:'sunset', label:'노을'},
      {id:'night-rain', label:'밤·비'},
    ],
    slots,
    timeline,
    nextMilestone:partner ? nextMilestoneDay(partner.daysTogether) : 30,
    checklist:vowPreparationChecklist(state),
    routineDoneToday:(a.lastRoutineDay ?? -1) >= today,
    lastRoutineId:a.lastRoutineId || null,
    focusActiveToday:(a.focusBuffDay ?? -1) === today,
    routineCount:a.routineCount || 0,
    tokens:giftHistory.tokens || [],
    memories,
    badge:annexBadgeCount(state),
  };
}
