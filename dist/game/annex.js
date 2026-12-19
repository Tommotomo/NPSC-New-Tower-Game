// 안채 「내 방 / 우리 방(별채)」 핵심 규칙 (Phase 1 리뉴얼).
// 10층 공략 + 마을 거처 정착 시 해금. 혼자 살면 「내 방」, 연인·동거인과 함께 살면 「우리 방」으로 표기한다.
// 꾸미기(고양이방 방식 6슬롯+4테마+아늑함) · D+N 기념일 · 깜짝 쪽지 · 탁자 식사 · 자동 추억 앨범 · 동적 대사.
export const ANNEX_ENABLED = true;

import {
  ANNEX_COZY_MAX,
  ANNEX_COZY_TIERS,
  ANNEX_MEMO_MAX_LEN,
  ANNEX_MEMORY_LIMIT,
  ANNEX_REPLY_MAX_LEN,
  ANNEX_NOTE_GIFTS,
  ANNEX_STAMP_PLACES,
  annexMilestoneDays,
  annexMilestoneMeta,
  ANNEX_MILESTONES,
  ANNEX_PROP_BY_ID,
  ANNEX_PROPS,
  ANNEX_ROUTINE_BY_ID,
  ANNEX_ROUTINES,
  ANNEX_SLOT_BY_ID,
  ANNEX_SLOTS,
  ANNEX_THEME_BY_ID,
  ANNEX_THEMES,
  ANNEX_TIME_MODES,
  ROMANTIC_STAGE_RANK,
  ROMANTIC_STAGE_SET,
  ROMANTIC_STAGES,
  annexCozyTier,
  annexQuoteFor,
  annexTableItemName,
  initialAnnex,
  isAnnexTableItem,
  restoreAnnex,
} from './annex-data.js';
import {characterAffinities} from './affinity.js';
import {travellingParty} from './party.js';
import {npcActivityContext} from './npc-activities.js';
import {giftHistoryForPerson} from './gift-system.js';
import {kitchenDishByItem,kitchenIconPath,kitchenQualityOf} from './kitchen-data.js';
import {changePlayResource,playResource} from './play-resources.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {expeditionBonds} from './bond-records.js';
import {porchMemoryEvents} from './porch-memory.js';
import {homeCityId,homeCitySpec,homeDwellingName,isAtHomeCity} from './home-city.js';
import {labOpen,setHousemate,yardBlock,yardHome,yardOpen} from './yard.js';
import {adventureDay,isRainyWeather,isSnowyWeather,worldTime,worldWeather} from './world-clock.js';
import {annexDiarySchedule,annexWritingTime,isAnnexReplyDay} from './annex-time.js';
import {placeById} from './data.js';
import {diaryReader,conflictsWithReader} from './annex-reader.js';
import {previousAnnexDiaryText,repeatsAnnexDiarySentence,withoutRepeatedAnnexDiarySentences} from './annex-diary-repetition.js';
import {
  annexStageGreeting,
  annexVoiceProfile,
  buildAnnexVoiceRequest,
  buildLocalAnnexNoteText,
  buildLocalAnnexQuote,
  buildLocalAnnexTalkLines,
  gatherAnnexVoiceContext,
  parseAnnexVoiceResponse,
} from './annex-voice.js';

export {parseAnnexVoiceResponse} from './annex-voice.js';

export {
  ANNEX_COZY_MAX,
  ANNEX_COZY_TIERS,
  ANNEX_MEMO_MAX_LEN,
  ANNEX_REPLY_MAX_LEN,
  ANNEX_MILESTONES,
  ANNEX_PROPS,
  ANNEX_ROUTINES,
  ANNEX_SLOTS,
  ANNEX_THEMES,
  ANNEX_TIME_MODES,
  ROMANTIC_STAGES,
} from './annex-data.js';

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);

// dist/assets/yard/character/characters.json에 등록된 전체 NPC 29명 통합 시트 매핑
export const ANNEX_SPRITE_BY_NAME = Object.freeze({
  '차무연':'./assets/yard/character/npc-01.png',
  '사현서':'./assets/yard/character/npc-02.png',
  '사현우':'./assets/yard/character/npc-03.png',
  '원새벽':'./assets/yard/character/npc-04.png',
  '사공묵':'./assets/yard/character/npc-05.png',
  '백해든':'./assets/yard/character/npc-06.png',
  '위재이':'./assets/yard/character/npc-07.png',
  '편도아':'./assets/yard/character/npc-08.png',
  '단우주':'./assets/yard/character/npc-09.png',
  '하늘':'./assets/yard/character/npc-10.png',
  '남라온':'./assets/yard/character/npc-11.png',
  '채이레':'./assets/yard/character/npc-12.png',
  '도의현':'./assets/yard/character/npc-13.png',
  '위새봄':'./assets/yard/character/npc-14.png',
  '해원결':'./assets/yard/character/npc-15.png',
  '천태율':'./assets/yard/character/npc-16.png',
  '권파도':'./assets/yard/character/npc-17.png',
  '연혜성':'./assets/yard/character/npc-18.png',
  '주연호':'./assets/yard/character/npc-19.png',
  '태사랑':'./assets/yard/character/npc-20.png',
  '명이한':'./assets/yard/character/npc-21.png',
  '탁나비':'./assets/yard/character/npc-22.png',
  '남궁헌':'./assets/yard/character/npc-23.png',
  '강서하':'./assets/yard/character/npc-24.png',
  '모세':'./assets/yard/character/npc-25.png',
  '미리암':'./assets/yard/character/npc-26.png',
  '카인':'./assets/yard/character/npc-27.png',
  '마고':'./assets/yard/character/npc-r01.png',
  '도톰':'./assets/yard/character/npc-r04.png',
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

function hashSeed(text) {
  let h=2166136261;
  for (const ch of String(text)) h=Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// ------------------------------------------------------------------ 연인 · 동거인 · 방 이름 · 해금 판정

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

function homeSettledDays(state) {
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const settledAt=Number.isSafeInteger(state?.home?.settledAt) ? state.home.settledAt : 0;
  const settledDay=Math.floor(settledAt / (24 * 60)) + 1;
  return Math.max(1, today - settledDay + 1);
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
      quote:annexStageGreeting(name, stage, state),
      sprite:ANNEX_SPRITE_BY_NAME[name] || null,
      isRomantic:true,
    });
  }
  list.sort((a,b)=>(b.rank - a.rank) || (b.score - a.score) || a.name.localeCompare(b.name,'ko'));
  return list;
}

// 미해금 상태(10층 미완료 또는 정착한 거처 없음) 시 탭이 보이지 않는다.
export function annexOpen(state) {
  return ANNEX_ENABLED && yardOpen(state) && Boolean(homeCityId(state));
}

// 안채와 뒤뜰은 「동거인」 한 사람만 따른다(뒤뜰·의상실·목장과 같은 tower.yard.home.mate).
// 동거인이 연인이면 연인 방, 아니면 동거인 방, 동거인이 없으면 null(솔로).
export function activeAnnexCompanion(state) {
  const mate=yardHome(state)?.mate;
  if (!mate) return null;
  const romantic=romanticPartners(state).find(p=>p.name===mate);
  if (romantic) return romantic;
  const days=homeSettledDays(state);
  return {
    name:mate,
    stage:'동거인',
    rank:1,
    score:characterAffinities(state).get(mate)?.score ?? 0,
    daysTogether:days,
    milestones:{연인:null, 약혼자:null, 부부:null},
    quote:annexStageGreeting(mate, '동거인', state),
    sprite:ANNEX_SPRITE_BY_NAME[mate] || null,
    isRomantic:false,
  };
}

export function activeAnnexPartner(state) {
  const companion=activeAnnexCompanion(state);
  return companion?.isRomantic ? companion : null;
}

// 옛 저장본은 안채가 연인을 따로 골랐다(annex.partner, 없으면 첫 연인). 동거인이 비어 있으면
// 그 사람을 동거인으로 옮긴다. 이미 동거인을 정해 두었다면 그 선택을 따른다. 한 번만 옮기고 칸을 지운다.
export function migrateHousemate(state) {
  const yard=state?.tower?.yard, a=yard?.annex;
  if (!plain(a) || !Object.hasOwn(a,'partner')) return false;
  const saved=a.partner;
  delete a.partner;
  if (yardHome(state).mate) return true;
  const partners=romanticPartners(state);
  const pick=partners.find(p=>p.name===saved) || partners[0];
  if (pick) yard.home={...yardHome(state),mate:pick.name};
  return true;
}

// 혼자 살면 「내 방」, 연인 또는 동거인과 함께 살면 「우리 방」!
export function annexRoomLabel(state) {
  return activeAnnexCompanion(state) ? '우리 방' : '내 방';
}

export function annexDaysTogether(state) {
  const comp=activeAnnexCompanion(state);
  return comp ? comp.daysTogether : homeSettledDays(state);
}

// ------------------------------------------------------------------ 시간대 · 소품 해금 · 아늑함 · 서약 준비

const TOD_META = Object.freeze({
  morning:     {id:'morning',    file:'annex-morning.png',    label:'아침',   title:'아침 햇살 방'},
  sunset:      {id:'sunset',     file:'annex-sunset.png',     label:'노을',   title:'노을 지는 방'},
  'night-rain':{id:'night-rain', file:'annex-night-rain.png', label:'밤·비', title:'밤·비 내리는 방'},
});

export function annexTimeOfDay(state) {
  const override=annexOf(state)?.timeOverride;
  if (override && TOD_META[override]) return {...TOD_META[override], isOverride:true};
  const time=state?.clock ? worldTime(state) : {period:'저녁'};
  const weather=state?.clock ? worldWeather(state) : null;
  if (isRainyWeather(weather?.id) || time.period==='밤') return {...TOD_META['night-rain'], isOverride:false};
  if (time.period==='저녁') return {...TOD_META.sunset, isOverride:false};
  return {...TOD_META.morning, isOverride:false};
}

export function annexPropUnlocked(state, prop, companion=null) {
  if (!prop) return false;
  const p=companion || activeAnnexCompanion(state);
  const dday=annexDaysTogether(state);
  switch (prop.unlock) {
    case 'base': return true;
    case 'sailport': return Boolean(state?.visited?.includes('sailport'));
    case 'garden': return Boolean((state?.tower?.yard?.seen?.length || 0) >= 1 || (state?.items?.['item.gift.wildflower'] || 0) > 0);
    case 'lab': return labOpen(state);
    case 'token': return Boolean((p?.isRomantic && giftHistoryForPerson(state, p.name).tokens.length > 0) || dday >= 30);
    default: return true;
  }
}

function slotUnlockedFor(slot, companion, dday) {
  const rank=companion?.isRomantic ? (companion.rank || 1) : 1;
  return rank >= slot.minRank || (slot.minDay && dday >= slot.minDay);
}

function annexForDisplay(state) {
  const raw=annexOf(state);
  const slots={...raw?.slots};
  if (!Object.hasOwn(slots,'window') && Object.hasOwn(slots,'crate')) slots.window=slots.crate;
  if (!Object.hasOwn(slots,'rug') && Object.hasOwn(slots,'bedside')) slots.rug=slots.bedside;
  const defaults=initialAnnex();
  return {...defaults,...raw,slots:{...defaults.slots,...slots}};
}

export function annexCozyScore(state) {
  const a=annexForDisplay(state);
  const theme=ANNEX_THEME_BY_ID.get(a.theme) || ANNEX_THEMES[0];
  const comp=activeAnnexCompanion(state);
  const dday=annexDaysTogether(state);
  let score=theme.cozy || 2;
  for (const s of ANNEX_SLOTS) {
    if (!slotUnlockedFor(s, comp, dday)) continue;
    const id=a.slots?.[s.id];
    if (!id) continue;
    const prop=ANNEX_PROP_BY_ID.get(id);
    if (prop) score+=prop.cozy || 1;
    else if (kitchenDishByItem.has(id)) score+=2;
  }
  return Math.min(ANNEX_COZY_MAX, score);
}

function* claimableMilestones(state, dday) {
  const claimed=new Set(annexOf(state)?.claimedMilestones || []);
  for (const mark of annexMilestoneDays(dday)) {
    if (mark>dday) return;
    if (!claimed.has(mark)) yield mark;
  }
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

// ------------------------------------------------------------------ 동적 대사 · AI 대화 캐시 · 깜짝 쪽지 · 자동 추억 앨범

export function activeAnnexAiVoice(state, companion=null) {
  const comp=companion || activeAnnexCompanion(state);
  if (!comp?.name) return null;
  const a=annexOf(state);
  const v=a?.aiVoice;
  if (!v || v.partner!==comp.name) return null;
  const today=state?.clock ? adventureDay(state.clock) : 1;
  return v.day===today ? v : null;
}

export function saveAnnexAiVoice(state, parsed, {model='',day,partner,partnerName}={}) {
  guardAnnex(state);
  const comp=activeAnnexCompanion(state);
  if (!comp?.name) throw new Error('함께 지내는 상대가 있어야 오늘의 대화를 저장할 수 있어.');
  const today=adventureDay(state.clock);
  checkDiaryTarget(today,comp.name,{day,partner:partner ?? partnerName});
  if (!parsed?.quote || !Array.isArray(parsed.lines) || !parsed.lines.length) {
    throw new Error('저장할 대화 내용이 비어 있어.');
  }
  const a=ensureAnnex(state);
  const previous=previousAnnexDiaryText(state,comp.name,today);
  const noteText=parsed.noteText ? String(parsed.noteText).slice(0,320) : null;
  a.aiVoice={
    day:today,
    partner:comp.name,
    quote:String(parsed.quote).slice(0, 320),
    lines:parsed.lines.slice(0, 8).map(l=>String(l).slice(0, 320)),
    noteText:noteText && annexDiarySchedule(state,comp.name).due &&
      !conflictsWithReader(noteText,diaryReader(state,comp.name)) && !repeatsAnnexDiarySentence(noteText,previous) ? noteText : null,
    gist:parsed.gist ? String(parsed.gist).slice(0, 120) : null,
    model:model ? String(model).slice(0, 160) : null,
    createdAt:new Date().toISOString(),
  };
  // 일기 모델이 쓴 글과 이미 답장하거나 선물을 받은 원문은 대화를 새로 받아도 유지한다.
  const entry=diaryEntry(a,today,comp.name);
  if (entry && !entry.autoId && a.aiVoice.noteText && !entry.fromAi && !entry.reply && !entry.claimed && (a.lastNoteDay ?? -1)<today) {
    entry.text=a.aiVoice.noteText;
    entry.fromAi=true;
  }
  return {ok:true, voice:a.aiVoice, message:`${comp.name}의 오늘 대화를 새로 받아 두었다.`};
}

export function prepareAnnexAiVoiceRequest(state,roomPets=null) {
  guardAnnex(state);
  const view=annexViewData(state,roomPets);
  if (!view.companion) throw new Error('함께 지내는 연인이나 동거인이 있어야 오늘의 대화를 받을 수 있어.');
  const voiceCtx=gatherAnnexVoiceContext(state, {
    companion:view.companion,
    tod:view.tod,
    tableDishName:view.tableDish?.name || '',
    claimable:view.claimableMilestones,
    noteAvailable:Boolean(view.note && !view.note.claimed),
    homeCity:view.homeCity,
    pet:view.pet,
    slots:view.slots,
    theme:view.theme,
    cozyTier:view.cozyTier,
    routineDoneToday:view.routineDoneToday,
    lastRoutineId:view.lastRoutineId,
  });
  return buildAnnexVoiceRequest(state, {
    companion:view.companion,
    ctx:voiceCtx,
    noteGiftLabel:view.note?.gift?.label || '',
  });
}

export function annexDynamicQuote(state, meta) {
  const ai=activeAnnexAiVoice(state, meta.companion);
  if (ai?.quote) return `“${ai.quote}”`;
  const ctx=meta.voiceCtx || gatherAnnexVoiceContext(state, meta);
  return buildLocalAnnexQuote(state, meta.companion, ctx);
}

export function annexTalkLines(state, meta) {
  const ctx=meta.voiceCtx || gatherAnnexVoiceContext(state, meta);
  const local=buildLocalAnnexTalkLines(state, meta.companion, ctx);
  const ai=activeAnnexAiVoice(state, meta.companion);
  if (!ai?.lines?.length) return local;
  const merged=[...ai.lines];
  for (const l of local) if (!merged.includes(l)) merged.push(l);
  return merged;
}

function freshLocalDiaryText(text,previous,companion,giftLabel,reader) {
  if (!repeatsAnnexDiarySentence(text,previous)) return text;
  const fresh=withoutRepeatedAnnexDiarySentences(text,previous);
  if (fresh && !conflictsWithReader(fresh,reader)) return fresh;

  const gift=josa(giftLabel.split(' · ').at(-1),'을','를');
  const style=annexVoiceProfile(companion.name).style;
  const polite=reader?.register==='polite' || (!reader?.register && /^(?:polite|formal)_/u.test(style));
  const end=!polite ? '어' : style.startsWith('formal_') ? '습니다' : '어요';
  const note='이 글을 덮기 전에 챙길 수 있도록 '+gift+' 곁에 두었'+end+'.';
  if (!repeatsAnnexDiarySentence(note,previous)) return note;

  // 어제의 일기는 320자 이내여서 이 날짜와 선물을 담은 문장을 모두 포함할 수 없다.
  const openings=[
    '함께 지낸 지 '+companion.daysTogether+'일째인 오늘,',
    '같이 보낸 날을 세어 보니 '+companion.daysTogether+'일째가 되는 오늘,',
    '우리의 '+companion.daysTogether+'번째 날에 이 글을 남기면서',
  ];
  const messages=[
    '이 글과 함께 볼 수 있도록 '+gift+' 손 닿는 곳에 두었',
    '이 글을 펼치면 바로 보일 자리에 '+gift+' 챙겨 놓았',
    '이 글을 읽다가 챙길 수 있게 '+gift+' 글 옆에 남겨 두었',
    '이 글에 한 줄 더 보태는 대신 '+gift+' 곁에 조용히 놓아 두었',
  ];
  const alternatives=openings.flatMap(opening=>messages.map(message=>opening+' '+message+end+'.'));
  return alternatives.find(candidate=>!repeatsAnnexDiarySentence(candidate,previous));
}

export function annexDailyNote(state, voiceCtx=null) {
  if (!annexOpen(state)) return null;
  const comp=activeAnnexCompanion(state);
  if (!comp) return null;
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const a=annexOf(state) || initialAnnex();
  const claimed=(a.lastNoteDay ?? -1) >= today;
  const spec=homeCitySpec(state);
  const archived=diaryEntry(a,today,comp.name);
  if (!archived && !annexDiarySchedule(state,comp.name).due) return null;
  const gift=archived ? ANNEX_NOTE_GIFTS.find(g=>g.label===archived.giftLabel)
    : ANNEX_NOTE_GIFTS[hashSeed(`${state?.id || 'slot'}:${today}:${comp.name}:annex-note`) % ANNEX_NOTE_GIFTS.length];
  if (archived) return {from:comp.name,day:today,claimed,text:archived.text,gift,fromAi:archived.fromAi};
  const ai=activeAnnexAiVoice(state, comp);
  const reader=diaryReader(state,comp.name);
  const previous=previousAnnexDiaryText(state,comp.name,today);
  const aiNote=ai?.noteText && !conflictsWithReader(ai.noteText,reader) &&
    !repeatsAnnexDiarySentence(ai.noteText,previous) ? ai.noteText : null;
  const wt=state?.clock ? worldTime(state) : {season:'봄'};
  const local=()=>buildLocalAnnexNoteText(state, comp, {
    cityName:spec?.cityName || '',
    giftLabel:gift.label,
    period:annexWritingTime(comp.name).period,
    season:wt.season || '봄',
    latestGift:voiceCtx?.latestGift || null,
  });
  return {
    from:comp.name,
    day:today,
    claimed,
    text:aiNote || freshLocalDiaryText(local(),previous,comp,gift.label,reader),
    gift,
    fromAi:Boolean(aiNote),
  };
}

// D+는 관계에 따라 바뀔 수 있어 실제 조합 키는 상대 이름과 모험 날짜로 정한다.
const diaryEntry=(a,day,partner)=>a?.diary?.find(e=>e.day===day && e.partner===partner);
function checkDiaryTarget(today,who,{day,partner}) {
  if (day!==undefined && day!==today || partner!==undefined && partner!==who) {
    throw new Error('날짜나 상대가 바뀌었어. 오늘의 일기를 다시 열어 줘.');
  }
}

const DIARY_TITLES = {
  아침:['아침 창가에서','햇살이 닿는 자리','나서기 전에'],
  낮:['잠시 쉬어 가며','오후의 찻잔','한낮의 창가'],
  밤:['등불 아래','하루를 마치며','불을 끄기 전에'],
};

function residenceStamp(state) {
  const home=homeCityId(state);
  return ANNEX_STAMP_PLACES.includes(home) ? home : 'tower0';
}

// 함께 있는 장소와 공개된 독립 활동만 현재 위치의 근거로 쓴다.
// 우편 수령처·고향·지난 만남은 현 위치가 아니므로 그 밖에는 거처의 우표를 쓴다.
export function annexStampPlace(state,companion=activeAnnexCompanion(state)) {
  const name=companion?.name;
  if (!name) return residenceStamp(state);
  const here=travellingParty(state).includes(name) || state.encounter===name || state.scenePeople?.includes(name);
  const city=here ? state.place : npcActivityContext(state,name).current?.place;
  return ANNEX_STAMP_PLACES.includes(city) ? city : residenceStamp(state);
}

// 열람용 사본. 방에 처음 온 날에는 저장 이전에도 같은 글을 미리 볼 수 있다.
export function annexDiaryEntries(state,view=null) {
  if (!view) return annexViewData(state).diary;
  if (!view.open || !view.companion) return [];
  const {note,companion,dday}=view;
  const a=annexOf(state);
  const saved=a?.diary || [];
  const day=adventureDay(state.clock);
  // 우표가 없는 예전 기록은 거처의 우표로 보여 준다. 정시 전에도 지난 글은 읽을 수 있다.
  const fallback=residenceStamp(state);
  const history=saved.filter(e=>e.partner===companion.name && e.day<day)
    .sort((a,b)=>b.day-a.day).map(e=>({...e,placeId:e.placeId ?? fallback,archived:true}));
  if (!note) return history;
  const current=diaryEntry(a,note.day,note.from);
  const slot=annexWritingTime(note.from);
  const titles=DIARY_TITLES[slot.period];
  const today=current || {
    day:note.day, partner:note.from, dday, time:slot.period, writtenAt:slot.time,
    placeId:annexStampPlace(state,view.companion),
    title:titles[hashSeed(note.from+':'+note.day+':diary') % titles.length],
    text:note.text, giftLabel:note.gift.label, claimed:note.claimed, reply:'', fromAi:note.fromAi,
  };
  return [{...today,placeId:today.placeId ?? fallback,claimed:note.claimed,archived:Boolean(current)},...history];
}

// 수동 열람과 답장·수령은 뒤뜰을 돌볼 수 있을 때만 허용한다.
export function archiveAnnexDiary(state,expected={}) {
  if (!annexOpen(state) || yardBlock(state)) return {ok:false,changed:false,entry:null};
  const who=activeAnnexCompanion(state)?.name;
  if (!who) return {ok:false,changed:false,entry:null};
  const today=adventureDay(state.clock);
  checkDiaryTarget(today,who,expected);
  const prior=diaryEntry(annexOf(state),today,who);
  if (prior) return {ok:true,changed:false,entry:{...prior}};
  const draft=annexDiaryEntries(state)[0];
  if (!draft || draft.day!==today) return {ok:false,changed:false,entry:null};
  const {archived,...entry}=draft;
  const a=annexOf(state) || ensureAnnex(state);
  (a.diary ??= []).push(entry);
  return {ok:true,changed:true,entry:{...entry}};
}

// 상대는 플레이어가 탑에 있어도 글을 남긴다. 날짜를 건너뛴 경우 작성 직전의 상태를 참조한다.
export function archiveScheduledDiary(state,source,day,partner) {
  const a=annexOf(state) || ensureAnnex(state);
  if (!a || diaryEntry(a,day,partner)) return null;
  const draft=annexDiaryEntries(source)[0];
  if (!draft || draft.day!==day || draft.partner!==partner || draft.archived) return null;
  const {archived,...entry}=draft;
  entry.autoId=crypto.randomUUID();
  (a.diary ??= []).push(entry);
  return entry;
}

export function saveAnnexDiaryReply(state,rawText,{day,partner}={}) {
  guardAnnex(state);
  if (!Number.isSafeInteger(day) || !partner) throw new Error('답장할 일기를 골라 줘.');
  const reply=typeof rawText==='string' ? rawText.replace(/\r\n?/gu,'\n').trim() : '';
  if (!reply) throw new Error('답장을 적어 줘.');
  if (reply.length>ANNEX_REPLY_MAX_LEN) throw new Error(`답장은 ${ANNEX_REPLY_MAX_LEN}자 안으로 적어 줘.`);
  const schedule=annexDiarySchedule(state,partner);
  if (!isAnnexReplyDay(schedule,day)) throw new Error(`답장은 일기를 쓴 다음 날 아침 ${schedule.time} 전까지만 남길 수 있어.`);
  if (activeAnnexCompanion(state)?.name!==partner) throw new Error('상대가 바뀌었어. 일기를 다시 열어 줘.');
  const today=day===schedule.day;
  if (today) archiveAnnexDiary(state,{day,partner});
  const entry=diaryEntry(annexOf(state),day,partner);
  if (!entry) throw new Error('답장할 일기를 찾을 수 없어.');
  entry.reply=reply;
  return {ok:true,entry:{...entry},message:today?'오늘의 일기에 답장을 남겼어.':'어제의 일기에 답장을 남겼어.'};
}

function clipAlbum(text, max=110) {
  const clean=String(text ?? '').replace(/\s+/gu,' ').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function buildTurnDayEstimator(state, today) {
  const anchors=[[0, 1]];
  for (const line of state?.log || []) {
    const t=line?.turn;
    if (!Number.isInteger(t) || t < 0) continue;
    const d=Number.isInteger(line.giftAction?.day) ? line.giftAction.day
      : Number.isInteger(line.annexAction?.day) ? line.annexAction.day
      : Number.isInteger(line.day) ? line.day : null;
    if (d !== null && d >= 1) anchors.push([t, Math.min(today, d)]);
  }
  const maxTurn=Math.max(1, state?.turn ?? 0);
  anchors.push([maxTurn, Math.max(1, today)]);
  anchors.sort((a,b)=>(a[0]-b[0]) || (a[1]-b[1]));
  // 단조 증가 정제
  const mono=[];
  for (const pt of anchors) {
    if (!mono.length) { mono.push(pt); continue; }
    const last=mono[mono.length - 1];
    if (pt[0] === last[0]) { last[1]=Math.max(last[1], pt[1]); continue; }
    mono.push([pt[0], Math.max(last[1], pt[1])]);
  }
  return turn => {
    if (!Number.isInteger(turn) || turn <= 0) return 1;
    if (turn >= maxTurn) return Math.max(1, today);
    for (let i=1;i<mono.length;i++) {
      const [t0,d0]=mono[i-1], [t1,d1]=mono[i];
      if (turn <= t1) {
        if (t1 === t0) return d1;
        return Math.max(1, Math.round(d0 + (d1 - d0) * ((turn - t0) / (t1 - t0))));
      }
    }
    return Math.max(1, today);
  };
}

function autoAlbumEntries(state, companion, homeCity, milestones, savedMemories) {
  const out=[];
  const seenIds=new Set();
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const dday=annexDaysTogether(state);
  const settledAt=Number.isSafeInteger(state?.home?.settledAt) ? state.home.settledAt : 0;
  const settledDay=state?.clock ? adventureDay(state.clock, settledAt) : (Math.floor(settledAt / (24 * 60)) + 1);
  const originDay=companion?.isRomantic ? Math.max(1, today - dday + 1) : Math.max(1, settledDay);
  const dayForTurn=buildTurnDayEstimator(state, today);

  const pushEntry=(id, advDay, tag, text, {explicitRel=null}={})=>{
    if (!text || seenIds.has(id)) return;
    seenIds.add(id);
    const safeAdv=Number.isInteger(advDay) ? Math.max(1, Math.min(today, advDay)) : today;
    const rel=Number.isInteger(explicitRel) ? explicitRel : (safeAdv - originDay + 1);
    const dayLabel=rel >= 1 ? `D+${rel}` : `${safeAdv}일차`;
    out.push({id, day:rel, dayLabel, tag, auto:true, text:clipAlbum(text, 128)});
  };

  // ① 거처 입주
  pushEntry(
    'auto-home-settle',
    settledDay,
    '입주',
    `${homeCity?.name || '마을'}의 ${homeCity?.dwelling || '거처'}에 첫 짐을 풀었다.`,
  );

  // ② 최근 기억에서 밀려난 기념일도 앨범에 한 번씩 남긴다.
  const recorded=new Set(savedMemories.filter(m=>m.kind==='anniv').map(m=>m.day));
  for (const meta of milestones) {
    const mark=meta.day;
    if (meta.reached && !recorded.has(mark)) {
      pushEntry(
        `auto-dday-${mark}`,
        originDay + mark - 1,
        '기념일',
        companion
          ? `${josa(companion.name,'과','와')} 함께 ${meta.title}(D+${mark})을 맞이했다.`
          : `${homeCity?.dwelling || '거처'} 입주 ${meta.title}(D+${mark})을 맞이했다.`,
        {explicitRel:mark},
      );
    }
  }

  const name=companion?.name || null;
  const log=Array.isArray(state?.log) ? state.log : [];

  // ③ 관계 전환 · 증표 · 선물 · 전투 치유 (실제 로그 기반)
  if (name) {
    const stageDone=new Set();
    const giftSeen=new Set();
    const giftRows=[];
    const healRows=[];

    for (const line of log) {
      if (line?.role!=='system') continue;
      const ga=line.giftAction;
      if (ga?.person===name) {
        const gDay=Number.isInteger(ga.day) ? ga.day : dayForTurn(line.turn);
        const placeName=ga.token?.place || (line.place && placeById[line.place]?.name) || '';
        const placePrefix=placeName ? `${placeName}에서 ` : '';
        if (ga.relationSet && ROMANTIC_STAGE_SET.has(ga.relationSet) && !stageDone.has(ga.relationSet)) {
          stageDone.add(ga.relationSet);
          const itemPart=ga.token?.itemName ? `${josa(ga.token.itemName,'을','를')} 건네며 ` : '';
          pushEntry(`auto-stage-${ga.relationSet}`, gDay, '기념일', `${placePrefix}${itemPart}${josa(name,'과','와')} ${ga.relationSet} 사이가 되었다.`);
          continue;
        }
        const itemName=ga.itemName || ga.token?.itemName || '';
        if (itemName) {
          const gKey=`${gDay}:${itemName}`;
          if (!giftSeen.has(gKey)) {
            giftSeen.add(gKey);
            const priority=ga.token ? 3 : ga.reaction==='love' ? 2 : ga.reaction==='like' ? 1 : 0;
            giftRows.push({
              id:`auto-gift-${gDay}-${giftRows.length}`,
              day:gDay,
              priority,
              text:ga.token
                ? `${placePrefix}${name}에게 ${ga.token.label || '증표'} 「${itemName}」${josa(itemName,'을','를').slice(itemName.length)} 건넸다.`
                : ga.reaction==='love'
                  ? `${placePrefix}${name}에게 「${itemName}」${josa(itemName,'을','를').slice(itemName.length)} 건네자 무척 기뻐했다.`
                  : ga.reaction==='like'
                    ? `${placePrefix}${name}에게 「${itemName}」${josa(itemName,'을','를').slice(itemName.length)} 선물해 마음을 나눴다.`
                    : `${placePrefix}${name}에게 「${itemName}」${josa(itemName,'을','를').slice(itemName.length)} 건넸다.`,
            });
          }
        }
      } else if (line.rpChange?.person===name && line.rpChange.field==='relationship' && ROMANTIC_STAGE_SET.has(line.rpChange.value) && !stageDone.has(line.rpChange.value)) {
        stageDone.add(line.rpChange.value);
        const d=Number.isInteger(line.day) ? line.day : dayForTurn(line.turn);
        pushEntry(`auto-stage-${line.rpChange.value}`, d, '기념일', `${josa(name,'과','와')} ${line.rpChange.value} 사이가 되었다.`);
      } else if (line.companionHeal?.person===name) {
        healRows.push({id:`auto-heal-${line.id || healRows.length}`, day:Number.isInteger(line.day) ? line.day : dayForTurn(line.turn), place:line.place});
      }
    }

    // 관계 전환 fallback (giftAction이 구형/생략된 경우 milestones 활용)
    if (companion.isRomantic) {
      for (const st of ROMANTIC_STAGES) {
        if (!stageDone.has(st) && Number.isInteger(companion.milestones?.[st])) {
          pushEntry(`auto-stage-${st}`, companion.milestones[st], '기념일', `${josa(name,'과','와')} ${st} 사이가 되었다.`);
        }
      }
    }

    // 선물은 증표·최애·호감 우선으로 최대 16건 수록
    const pickedGifts=[
      ...giftRows.filter(r=>r.priority >= 2),
      ...giftRows.filter(r=>r.priority === 1),
      ...(giftRows.length <= 6 ? giftRows.filter(r=>r.priority === 0) : []),
    ].slice(-16);
    for (const g of pickedGifts) pushEntry(g.id, g.day, '선물', g.text);

    // 전투 중 서로 치료해 준 기억 (최대 4건)
    for (const hRow of healRows.slice(-4)) {
      const pName=(hRow.place && placeById[hRow.place]?.name) || '탑';
      pushEntry(hRow.id, hRow.day, '모험', `${pName}의 위기 속에서 ${name}의 상처를 돌보며 서로를 지켜 냈다.`);
    }

    // ④ 주고받은 편지 & 만남 약속 (state.field.mail)
    const mail=state?.field?.mail;
    if (mail && typeof mail==='object') {
      const bodies=mail.bodies && typeof mail.bodies==='object' ? mail.bodies : {};
      const inbox=(Array.isArray(mail.inbox) ? mail.inbox : [])
        .filter(m=>m?.from===name && m.openedAt !== null && m.openedAt !== undefined)
        .slice(0, 16);
      for (const m of inbox) {
        const mDay=state?.clock ? adventureDay(state.clock, m.sentAt ?? m.arriveAt ?? 0) : today;
        const body=bodies[m.id];
        const snippet=body?.gist || m.formal?.subject || (Array.isArray(m.must) && m.must[0]) || '';
        const text=snippet
          ? `${name}의 편지 — “${clipAlbum(snippet, 78)}”`
          : `${name}에게서 반가운 편지가 도착했다.`;
        pushEntry(`auto-mail-in-${m.id}`, mDay, '편지', text);
      }

      const outbox=(Array.isArray(mail.outbox) ? mail.outbox : [])
        .filter(m=>m?.to===name && m.status!=='draft' && Number.isSafeInteger(m.sentAt))
        .slice(-10);
      for (const m of outbox) {
        const mDay=state?.clock ? adventureDay(state.clock, m.sentAt) : today;
        const snippet=clipAlbum(String(m.text || '').split(/[\n.!?]/u)[0] || m.text || '', 68);
        pushEntry(`auto-mail-out-${m.id}`, mDay, '편지', `${name}에게 편지를 보냈다 — “${snippet}”`);
      }

      const appts=(Array.isArray(mail.appointments) ? mail.appointments : [])
        .filter(a=>a?.with===name && ['done','confirmed'].includes(a.status))
        .slice(-8);
      for (const ap of appts) {
        const pName=placeById[ap.place]?.name || ap.place || '마을';
        const apDay=Number.isInteger(ap.day) ? ap.day : today;
        pushEntry(`auto-appt-${ap.id}`, apDay, '편지', `${pName}에서 ${josa(name,'과','와')} 만남 약속을 ${ap.status==='done' ? '지켰다' : '잡았다'}.`);
      }
    }

    // ⑤ 평상 다과 · 대화 · 특별 방문 (porchMemoryEvents)
    const porchEvents=porchMemoryEvents(state, {person:name})
      .filter(ev=>['tea-conversation','tea-share','special-visit','tea-favor','first','again'].includes(ev.kind))
      .slice(-12);
    for (const ev of porchEvents) {
      const evDay=dayForTurn(ev.turn);
      let text='';
      if (ev.kind==='tea-conversation') {
        text=ev.said ? `평상에서 마주 앉아 나눈 말 — “${clipAlbum(ev.said, 72)}”` : `평상 처마 아래에서 ${josa(name,'과','와')} 도란도란 이야기를 나눴다.`;
      } else if (ev.kind==='tea-share') {
        text=`평상에서 ${josa(name,'과','와')} 「${ev.item || '다과'}」를 나눴다${ev.line ? ` — “${clipAlbum(ev.line, 56)}”` : '.'}`;
      } else if (ev.kind==='special-visit') {
        text=`평상에 찾아온 ${josa(name,'과','와')} 특별한 시간을 보냈다${ev.reply ? ` — “${clipAlbum(ev.reply, 60)}”` : '.'}`;
      } else if (ev.kind==='tea-favor') {
        text=`평상에서 ${name}의 부탁을 들어주었다${ev.rewardItem ? ` (답례: ${ev.rewardItem})` : '.'}`;
      } else if (ev.noteText) {
        text=`평상 쪽지판에 ${name}가 남긴 글 — “${clipAlbum(ev.noteText, 68)}”`;
      }
      if (text) pushEntry(`auto-porch-${ev.id}`, evDay, '평상', text);
    }

    // ⑥ 인연 스토리 기록 (expeditionBonds)
    for (const rec of expeditionBonds(state)) {
      if (Array.isArray(rec.people) && rec.people.includes(name) && rec.note) {
        pushEntry(`auto-bond-${rec.people.join('-')}`, today, '모험', `${rec.people.join(' · ')} 인연 기록 — ${rec.note}`);
      }
    }
  }

  // ⑦ 장(章) 요약 & 인물의 기억 쪽지 (state.field.chronicle)
  const chronicle=state?.field?.chronicle;
  if (chronicle && typeof chronicle==='object') {
    const chapters=Array.isArray(chronicle.chapters) ? chronicle.chapters : [];
    const matchedChapters=name
      ? chapters.filter(ch=>Array.isArray(ch?.characterNotes?.[name]) && ch.characterNotes[name].length > 0).slice(-16)
      : chapters.slice(-12);
    for (const ch of matchedChapters) {
      const chDay=dayForTurn(ch.toTurn ?? ch.fromTurn);
      const line=name ? ch.characterNotes[name][0] : (ch.lines?.[0] || '');
      if (line) pushEntry(`auto-ch-${ch.id}`, chDay, '이야기', `〈${ch.title}〉 ${clipAlbum(line, 86)}`);
    }
    if (name && !matchedChapters.length) {
      const activeNote=chronicle.characterNotes?.[name];
      if (Array.isArray(activeNote?.lines)) {
        const nDay=dayForTurn(activeNote.throughTurn);
        activeNote.lines.slice(0, 3).forEach((line, i)=>{
          pushEntry(`auto-cnote-${i}`, nDay, '이야기', `${name}의 기억 — ${clipAlbum(line, 92)}`);
        });
      }
    }
  }

  // ⑧ 함께 키우는 멍냥이 출생 & 상대에게 분양한 식구
  const catsState=state?.tower?.cats;
  if (catsState && typeof catsState==='object') {
    const owned=Array.isArray(catsState.owned) ? catsState.owned : [];
    for (const rec of owned.filter(r=>Number.isSafeInteger(r?.bornAt)).slice(-6)) {
      const bDay=state?.clock ? adventureDay(state.clock, rec.bornAt) : today;
      const petName=rec.nickname || rec.stray?.name || '아기 식구';
      const kindWord=rec.stray?.species==='dog' ? '강아지' : '고양이';
      pushEntry(`auto-pet-born-${rec.id}`, bDay, '식구', `뒤뜰 둥지에서 아기 ${kindWord} 「${petName}」${josa(petName,'이','가').slice(petName.length)} 태어났다.`);
    }
    if (name) {
      const homes=Array.isArray(catsState.homes) ? catsState.homes : [];
      for (const rec of homes.filter(r=>r?.recipient?.name===name).slice(-6)) {
        const aDay=state?.clock && Number.isSafeInteger(rec.at) ? adventureDay(state.clock, rec.at) : today;
        const petName=rec.nickname || rec.stray?.name || '아이';
        const kindWord=rec.stray?.species==='dog' ? '강아지' : '고양이';
        pushEntry(`auto-pet-home-${rec.id}`, aDay, '식구', `${name}에게 ${kindWord} 「${petName}」${josa(petName,'을','를').slice(petName.length)} 분양해 새 식구를 맺어 주었다.`);
      }
    }
  }

  // ⑨ 탑 주요 층 돌파 & 대륙 방문 기록
  const cleared=state?.tower?.clearedFloors || [];
  const floorClearDay=new Map();
  for (const line of log) {
    const m=/^tower(\d+)$/u.exec(line?.place || '');
    if (!m) continue;
    const f=Number(m[1]);
    if (!floorClearDay.has(f)) floorClearDay.set(f, Number.isInteger(line.day) ? line.day : dayForTurn(line.turn));
  }
  for (const milestoneFloor of [10, 20, 30, 40, 50, 60, 75, 100, 125, 150, 175, 200]) {
    if (cleared.includes(milestoneFloor)) {
      const fDay=floorClearDay.get(milestoneFloor) ?? Math.min(today, Math.max(1, Math.round(milestoneFloor / 3)));
      pushEntry(
        `auto-floor-${milestoneFloor}`,
        fDay,
        '모험',
        companion
          ? `${josa(companion.name,'과','와')} 여정을 이어가며 탑 ${milestoneFloor}층을 돌파했다.`
          : `탑 ${milestoneFloor}층을 돌파하고 돌아와 방에서 숨을 골랐다.`,
      );
    }
  }

  const visitedTowns=(state?.visited || []).filter(id=>!String(id).startsWith('tower') && placeById[id]?.name);
  if (visitedTowns.length >= 6) {
    pushEntry(
      'auto-travel-towns',
      today,
      '모험',
      companion
        ? `${josa(companion.name,'과','와')} 대륙 곳곳 ${visitedTowns.length}개 마을의 바람을 함께 맞았다.`
        : `대륙 곳곳 ${visitedTowns.length}개 마을을 누비고 돌아왔다.`,
    );
  }

  return out;
}

const MEM_TAG = Object.freeze({
  anniv:'기념일',
  toast:'기념일',
  memo:'내 메모',
  tea:'일상',
  gear:'일상',
  heal:'일상',
  hearth:'일상',
  sunset:'일상',
  petplay:'식구',
  meal:'식탁',
  note:'쪽지',
  scene:'일상',
});

// 현재 상황(부상 · 기념일 · 탁자 요리 · 비/겨울 · 노을 · 반려동물 · 평온한 아침)에 딱 맞는 좌측 추천 선택지 1개 선정
export function annexSituationalRoutine(state, {companion, voiceCtx, tableDish, claimable, cozyTier, pet, routineDoneToday, lastRoutineId}) {
  const rest=cozyTier?.restPct || 15;
  const rom=Boolean(companion?.isRomantic);
  const romSuffix=rom ? ' · 신뢰 +2' : '';

  const build=id=>{
    if (id==='heal') {
      return {
        id:'heal', icon:'🩹',
        label:companion ? '상처 돌보며 휴식' : '상처 손질하며 휴식',
        sub:`체력·마나 +${rest + 15}% 집중 회복${romSuffix}`,
        doneSub:'오늘 상처를 돌보며 쉼',
        cta:'돌보기',
        reason:`체력 ${voiceCtx.hpPct}% · 회복이 필요한 상태`,
      };
    }
    if (id==='toast') {
      const m=claimable?.[claimable.length - 1] || annexDaysTogether(state);
      return {
        id:'toast', icon:'🥂',
        label:`D+${m} 기념 건배`,
        sub:`회복 +${rest}% · 집중 +1${romSuffix}`,
        doneSub:`오늘 D+${m} 기념 건배 완료`,
        cta:'건배',
        reason:`D+${m} 기념일 축하`,
      };
    }
    if (id==='meal') {
      const dishName=tableDish?.name || '오늘의 식탁';
      return {
        id:'meal', icon:'🍽️',
        label:dishName,
        sub:`식탁 요리 식사 · HP/MP 회복${romSuffix}`,
        doneSub:'오늘 탁자 요리를 나눠 먹음',
        cta:'먹기',
        reason:'탁자 위 주방 요리',
      };
    }
    if (id==='hearth') {
      const isRain=voiceCtx.tod?.id==='night-rain' || isRainyWeather(voiceCtx.weather?.id);
      return {
        id:'hearth', icon:'🔥',
        label:isRain ? '빗소리 들으며 불 쬐기' : '벽난로 불 쬐기',
        sub:`체력·마나 +${rest + 5}% 온기 회복${romSuffix}`,
        doneSub:'오늘 벽난로 불을 쬐며 쉼',
        cta:'불 쬐기',
        reason:isRain ? '비 내리는 밤' : '추운 날씨',
      };
    }
    if (id==='sunset') {
      return {
        id:'sunset', icon:'🌇',
        label:'창가 노을 감상',
        sub:`체력 +${rest}% · 마나 +${rest + 5}%${romSuffix}`,
        doneSub:'오늘 노을빛 아래 담소 완료',
        cta:'감상',
        reason:'저녁 노을 시간대',
      };
    }
    if (id==='petplay') {
      const pName=pet?.name || '멍냥이';
      return {
        id:'petplay', icon:'🐾',
        label:`${josa(pName,'과','와')} 나른한 시간`,
        sub:`함께 쓰다듬기 · 회복 +${rest}%${romSuffix}`,
        doneSub:'오늘 함께 쓰다듬으며 쉼',
        cta:'놀기',
        reason:pet?.species==='dog' ? `방을 돌아다니는 ${pName}` : `방석 위 ${pName}`,
      };
    }
    return {
      id:'tea', icon:'☕',
      label:'차 마시며 쉬기',
      sub:`체력·마나 +${rest}% 회복${romSuffix}`,
      doneSub:'오늘 차를 나누며 쉼',
      cta:'쉬기',
      reason:'평온한 휴식',
    };
  };

  // 오늘 이미 좌측 상황 선택지를 마쳤으면 실행한 항목을 그대로 유지해 완료 표시한다.
  if (routineDoneToday && lastRoutineId && lastRoutineId!=='gear' && ANNEX_ROUTINE_BY_ID.has(lastRoutineId)) {
    return build(lastRoutineId);
  }
  const dday=annexDaysTogether(state);
  const freshMilestone=(claimable || []).findLast(m=>dday >= m && (dday - m) <= 2);
  if (voiceCtx.injured || voiceCtx.tired) return build('heal');
  if (freshMilestone) return build('toast');
  if (tableDish) return build('meal');
  if (voiceCtx.tod?.id==='night-rain' || isRainyWeather(voiceCtx.weather?.id) || isSnowyWeather(voiceCtx.weather?.id) || voiceCtx.season==='겨울') {
    return build('hearth');
  }
  if (voiceCtx.tod?.id==='sunset') return build('sunset');
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if (pet && (hashSeed(`${state?.id || 'slot'}:${today}:petplay`) % 2 === 0)) return build('petplay');
  return build('tea');
}

export function annexBadgeCount(state) {
  if (!annexOpen(state)) return 0;
  const a=annexOf(state) || initialAnnex();
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const dday=annexDaysTogether(state);
  let count=0;
  if (!claimableMilestones(state, dday).next().done) count+=1;
  const note=annexDailyNote(state);
  if (note && !note.claimed) count+=1;
  if ((a.lastRoutineDay ?? -1) < today) count+=1;
  return Math.min(3, count);
}

export function canEnterAnnexSceneHere(state) {
  return atBackyard(state) || isAtHomeCity(state);
}

// ------------------------------------------------------------------ 행동 함수들

function guardAnnex(state) {
  if (!annexOpen(state)) throw new Error('10층 공략과 마을 거처 정착을 마친 뒤에 열린다.');
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}

function appendMemory(a, {day, partner, kind, text}) {
  const id=`ax-${day}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,6)}`;
  a.memories.unshift({id, day, partner:partner || '', kind, text:String(text).slice(0,240)});
  a.memories.length=Math.min(a.memories.length, ANNEX_MEMORY_LIMIT);
}

// 연인을 동거인으로 정한다. 안채·뒤뜰·의상실·목장이 모두 같은 동거인을 따른다.
export function selectAnnexPartner(state, name) {
  if (!annexOpen(state)) throw new Error('방이 아직 열리지 않았어.');
  const partners=romanticPartners(state);
  if (!partners.some(p=>p.name===name)) throw new Error('함께할 수 있는 연인이 아니야.');
  setHousemate(state,name);
  return {ok:true, message:`${name}과의 우리 방으로 전환했다.`};
}

export function setAnnexTimeOverride(state, mode) {
  if (!annexOpen(state)) throw new Error('방이 아직 열리지 않았어.');
  const a=ensureAnnex(state);
  if (!mode || mode==='auto') {
    a.timeOverride=null;
    return {ok:true, message:'방 조명을 현재 시각에 맞췄다.'};
  }
  if (!ANNEX_TIME_MODES.includes(mode)) throw new Error('알 수 없는 시간대야.');
  a.timeOverride=mode;
  return {ok:true, message:`${TOD_META[mode].title} 분위기로 바꿨다.`};
}

export function setAnnexTheme(state, themeId) {
  guardAnnex(state);
  const th=ANNEX_THEME_BY_ID.get(themeId);
  if (!th) throw new Error('없는 방 테마야.');
  const a=ensureAnnex(state);
  a.theme=th.id;
  return {ok:true, message:`방 테마를 「${th.name}」으로 바꿨다.`};
}

export function placeAnnexProp(state, slotId, itemId) {
  guardAnnex(state);
  const slot=ANNEX_SLOT_BY_ID.get(slotId);
  if (!slot) throw new Error('없는 꾸미기 자리야.');
  const comp=activeAnnexCompanion(state);
  const dday=annexDaysTogether(state);
  if (!slotUnlockedFor(slot, comp, dday)) {
    const need=slot.minRank===2 ? '약혼자 단계 (또는 입주 D+14)' : '부부 단계 (또는 입주 D+30)';
    throw new Error(`이 자리는 ${need}에서 열려.`);
  }
  const a=ensureAnnex(state);
  if (!itemId) {
    a.slots[slotId]=null;
    return {ok:true, message:`${slot.label} 자리를 비웠다.`};
  }
  const prop=ANNEX_PROP_BY_ID.get(itemId);
  if (prop) {
    if (!annexPropUnlocked(state, prop, comp)) throw new Error(`아직 해금되지 않은 소품이야 (${prop.unlockLabel}).`);
    for (const key of Object.keys(a.slots)) {
      if (a.slots[key]===itemId) a.slots[key]=null;
    }
    a.slots[slotId]=itemId;
    return {ok:true, message:`${slot.label}에 ${josa(prop.name,'을','를')} 놓았다.`};
  }
  if (slotId==='table' && isAnnexTableItem(itemId)) {
    if (!((state.items?.[itemId] || 0) > 0)) throw new Error('가방에 그 요리가 없어.');
    a.slots[slotId]=itemId;
    return {ok:true, message:`탁자에 ${josa(annexTableItemName(itemId),'을','를')} 올려 두었다.`};
  }
  throw new Error('이 자리에 놓을 수 없는 물건이야.');
}

export const annexNoteMemory=(partner,text)=>`${partner}의 쪽지: “${text}”`.slice(0,240);

// 탁자 위 깜짝 쪽지 읽기 & 소박한 선물 수령 (하루 1회, 0턴)
export function claimAnnexNote(state,expected={}) {
  guardAnnex(state);
  const note=annexDailyNote(state);
  if (!note) throw new Error('지금은 탁자에 놓인 쪽지가 없어.');
  checkDiaryTarget(note.day,note.from,expected);
  if (note.claimed) throw new Error('오늘 쪽지는 이미 확인했어.');
  const {entry}=archiveAnnexDiary(state,expected);
  const a=annexOf(state);
  diaryEntry(a,note.day,note.from).claimed=true;
  a.lastNoteDay=note.day;
  const g=note.gift || {};
  if (g.coins && state.field) state.field.coins=(state.field.coins || 0) + g.coins;
  if (g.hpPct) {
    const hp=playResource(state,'hp');
    if (hp.maximum) changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * g.hpPct / 100)));
  }
  if (g.mpPct) {
    const mp=playResource(state,'mp');
    if (mp.maximum) changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * g.mpPct / 100)));
  }
  appendMemory(a, {day:entry.dday, partner:note.from, kind:'note', text:annexNoteMemory(note.from,entry.text)});
  return {ok:true, message:`${note.from}의 쪽지 확인 · ${g.label || '마음을 받았다'}`};
}

// D+N 기념일 축하 & 기념 보상 수령
export function claimAnnexMilestone(state, rawDay) {
  guardAnnex(state);
  const mark=Number(rawDay);
  const comp=activeAnnexCompanion(state);
  const meta=annexMilestoneMeta(mark,comp?.isRomantic===true);
  if (!meta) throw new Error('알 수 없는 기념일이야.');
  const dday=annexDaysTogether(state);
  if (dday < mark) throw new Error(`아직 D+${mark}에 도달하지 않았어.`);
  const a=ensureAnnex(state);
  if (a.claimedMilestones.includes(mark)) throw new Error(`D+${mark} 기념일은 이미 축하했어.`);
  a.claimedMilestones=[...a.claimedMilestones, mark].sort((x,y)=>x-y);

  const today=state?.clock ? adventureDay(state.clock) : 1;
  const hp=playResource(state,'hp'), mp=playResource(state,'mp');
  if (hp.maximum) changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * 0.25)));
  if (mp.maximum) changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * 0.25)));

  const partnerName=comp?.name || '';
  const memText=comp
    ? `${comp.name}과(와) D+${mark} ${meta.title}을 축하하고 「${meta.rewardName}」 인장을 남겼다.`
    : `입주 D+${mark} ${meta.title}을 기념해 「${meta.rewardName}」 인장을 방에 남겼다.`;
  appendMemory(a, {day:mark, partner:partnerName, kind:'anniv', text:memText});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-ms-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`기념일 축하 · ${memText}`,
      annexAction:{person:comp?.isRomantic ? partnerName : '', kind:'anniv', mark, points:comp?.isRomantic ? 3 : 0, day:today},
    });
  }
  return {ok:true, message:`D+${mark} ${meta.title} 축하 완료! 「${meta.rewardName}」 인장 획득 (${meta.bonus})`};
}

// 기념 만찬 · 서약 준비 실행 (3조건 충족 시 실제 개최!)
export function celebrateAnnexFeast(state) {
  guardAnnex(state);
  const check=vowPreparationChecklist(state);
  if (!check.every(c=>c.ok)) throw new Error('특식 · 옷감 · 제철 꽃 준비를 모두 마친 뒤에 열 수 있어.');
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if ((a.vowCelebratedDay ?? -1) >= today) throw new Error('오늘은 이미 기념 만찬을 열었어.');
  a.vowCelebratedDay=today;

  const comp=activeAnnexCompanion(state);
  const hp=playResource(state,'hp'), mp=playResource(state,'mp');
  if (hp.maximum) changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * 0.25)));
  if (mp.maximum) changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * 0.25)));

  const partnerName=comp?.name || '';
  const memText=comp
    ? `${comp.name}과(와) 특식·꽃·옷감을 차려 정성스레 기념 만찬을 열었다.`
    : '정성스레 준비한 특식과 꽃으로 근사한 저녁 만찬을 열었다.';
  appendMemory(a, {day:annexDaysTogether(state), partner:partnerName, kind:'anniv', text:memText});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-feast-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`기념 만찬 · ${memText}`,
      annexAction:{person:comp?.isRomantic ? partnerName : '', kind:'feast', points:comp?.isRomantic ? 4 : 0, day:today},
    });
  }
  return {ok:true, message:comp?.isRomantic ? `${comp.name}과(와) 기념 만찬 완료 · 신뢰 +4 · HP/MP 회복` : '기념 만찬 완료 · HP/MP 회복'};
}

// 오늘의 일상 3택 1 (하루 1회, 0턴 · 아늑함 등급 보너스 연동)
export function doAnnexRoutine(state, routineId, petId=null) {
  guardAnnex(state);
  const spec=ANNEX_ROUTINE_BY_ID.get(routineId);
  if (!spec) throw new Error('선택할 수 없는 일상이야.');
  const comp=activeAnnexCompanion(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if (a.lastRoutineDay >= today) throw new Error(comp ? '오늘의 함께하기는 이미 마쳤어. 내일 다시 함께하자.' : '오늘의 휴식 시간은 이미 마쳤어. 내일 다시 쉬어 가자.');

  const tier=annexCozyTier(annexCozyScore(state));
  const restRatio=Math.max(0.10, tier.restPct / 100);
  let extraNote='';
  let memExtra='';
  const recover=(hpRate, mpRate)=>{
    const hp=playResource(state,'hp'), mp=playResource(state,'mp');
    const hpGain=hp.maximum && hpRate > 0 ? changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * hpRate))) : 0;
    const mpGain=mp.maximum && mpRate > 0 ? changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * mpRate))) : 0;
    const parts=[hpGain ? `HP +${hpGain}` : '', mpGain ? `MP +${mpGain}` : ''].filter(Boolean);
    if (parts.length) extraNote+=' · '+parts.join(' ');
  };

  if (routineId==='tea') {
    recover(restRatio, restRatio);
  } else if (routineId==='gear') {
    a.focusBuffDay=today;
    extraNote=tier.lv >= 2 ? ' · 오늘의 집중 +1 (아늑함 강화)' : ' · 오늘의 집중 +1';
  } else if (routineId==='meal') {
    const tableId=a.slots?.table;
    if (tableId && kitchenDishByItem.has(tableId)) memExtra=annexTableItemName(tableId);
    recover(restRatio + 0.05, memExtra ? 0.1 : 0);
    a.lastMealDay=today;
  } else if (routineId==='heal') {
    recover(restRatio + 0.15, restRatio + 0.15);
  } else if (routineId==='toast') {
    const dday=annexDaysTogether(state);
    const mark=Array.from(claimableMilestones(state,dday)).at(-1) ?? dday;
    memExtra=`D+${mark}`;
    a.focusBuffDay=today;
    recover(restRatio, restRatio);
    extraNote+=' · 오늘의 집중 +1';
  } else if (routineId==='hearth') {
    recover(restRatio + 0.05, restRatio + 0.05);
  } else if (routineId==='sunset') {
    recover(restRatio, restRatio + 0.05);
  } else if (routineId==='petplay') {
    const ownedPets=catRoster(state).filter(r=>r.owned);
    const pet=ownedPets.find(r=>r.id===petId) || ownedPets.find(r=>r.species==='cat') || ownedPets[0] || null;
    memExtra=pet?.name || '';
    recover(restRatio, restRatio);
  }

  const partnerName=comp?.name || '';
  const memText=spec.memoryLine(partnerName, memExtra);
  a.lastRoutineDay=today;
  a.lastRoutineId=routineId;
  a.routineCount=(a.routineCount || 0) + 1;
  appendMemory(a, {day:annexDaysTogether(state), partner:partnerName, kind:routineId, text:memText});

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`${annexRoomLabel(state)} 일상 · ${memText}`,
      annexAction:{person:comp?.isRomantic ? partnerName : '', kind:routineId, points:comp?.isRomantic ? 2 : 0, day:today},
    });
  }

  const label=comp ? spec.label : (routineId==='gear' ? '장비 손질하기' : spec.label);
  const message=comp?.isRomantic
    ? `${comp.name}과(와) ${label} 완료 · 신뢰 +2${extraNote}`
    : comp
      ? `${comp.name}과(와) ${label} 완료${extraNote}`
      : `${label} 완료${extraNote}`;
  return {ok:true, message, partner:partnerName || null};
}

// 「내 방 / 우리 방에서 장면 RP 이어가기 →」: 보통 장면 턴 + 현재 배치 소품·오늘 일상·D+N 문맥 1줄.
export function startAnnexScene(state) {
  guardAnnex(state);
  if (!canEnterAnnexSceneHere(state)) {
    throw new Error('0층이나 거처 도시에서만 방 장면으로 이어갈 수 있어.');
  }
  const comp=activeAnnexCompanion(state);
  const a=ensureAnnex(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const dday=annexDaysTogether(state);
  const tod=annexTimeOfDay(state);
  const roomName=annexRoomLabel(state);

  const placedNames=Object.values(a.slots || {})
    .filter(Boolean)
    .map(id=>annexTableItemName(id))
    .filter(Boolean)
    .slice(0,3);
  const routineSpec=a.lastRoutineDay===today && a.lastRoutineId ? ANNEX_ROUTINE_BY_ID.get(a.lastRoutineId) : null;
  const partnerName=comp?.name || '';
  const ctxParts=[
    comp
      ? `안채 ${roomName}(${tod.title}, D+${dday})에서 ${comp.stage} ${josa(comp.name,'과','와')} 함께 보내는 아늑한 시간이다.`
      : `안채 ${roomName}(${tod.title}, 입주 D+${dday})에서 조용히 숨을 고르며 보내는 나만의 아늑한 시간이다.`,
    placedNames.length ? `방 안에는 ${placedNames.join(', ')} 등이 놓여 있다.` : '',
    routineSpec ? `오늘 「${routineSpec.label}」 시간을 보냈다.` : '',
  ].filter(Boolean);

  appendMemory(a, {
    day:dday,
    partner:partnerName,
    kind:'scene',
    text:comp
      ? `${roomName}(${tod.title})에서 ${comp.name}과(와) 마주 앉아 깊은 이야기를 나누었다.`
      : `${roomName}(${tod.title})에서 조용히 쉬며 여정을 돌아보았다.`,
  });

  if (Array.isArray(state.log)) {
    state.log.push({
      id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `annex-scene-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      role:'system',
      place:state.place || 'tower0',
      turn:state.turn ?? 0,
      day:today,
      text:`${roomName} 시간 · ${comp ? `${josa(comp.name,'과','와')} ${tod.title}에서 마주 앉았다.` : `${tod.title}에서 조용히 휴식을 취했다.`}`,
      annexAction:{person:partnerName, kind:'scene', points:0, day:today, note:ctxParts.join(' ')},
    });
  }

  const declaration=comp
    ? `안채 ${roomName}(${tod.title})로 들어가 ${josa(comp.name,'과','와')} 나란히 앉아 조용한 시간을 이어간다.`
    : `안채 ${roomName}(${tod.title})로 들어가 조용히 나만의 시간을 보낸다.`;
  return {ok:true, partner:partnerName || null, declaration, note:ctxParts.join(' ')};
}

export function addAnnexMemo(state, rawText) {
  if (!annexOpen(state)) throw new Error('방이 아직 열리지 않았어.');
  const text=String(rawText || '').replace(/\s+/gu,' ').trim();
  if (!text) throw new Error('추억 앨범에 남길 한 줄을 적어 줘.');
  if (text.length > ANNEX_MEMO_MAX_LEN) throw new Error(`메모는 ${ANNEX_MEMO_MAX_LEN}자 안으로 적어 줘.`);
  const comp=activeAnnexCompanion(state);
  const a=ensureAnnex(state);
  appendMemory(a, {day:annexDaysTogether(state), partner:comp?.name || '', kind:'memo', text});
  return {ok:true, message:comp ? '우리 방 추억 앨범에 한 줄을 남겼다.' : '내 방 추억 앨범에 한 줄을 남겼다.'};
}

// narration.js용 장면 문맥: 방금 연 방 장면 턴에만 한 줄을 넘긴다.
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
            ? `안채 우리 방(${tod.title})에서 ${josa(who,'과','와')} 함께 보내는 아늑한 시간이다.`
            : `안채 내 방(${tod.title})에서 조용히 보내는 나만의 아늑한 시간이다.`),
        };
      }
      break;
    }
  }
  return null;
}

// ------------------------------------------------------------------ 화면 뷰 데이터

export function annexViewData(state,roomPets=null) {
  const open=annexOpen(state);
  if (!open) return {open:false, partners:[], partner:null, companion:null, homeCity:null, roomLabel:'내 방',diary:[]};
  const homeId=homeCityId(state);
  const spec=homeCitySpec(state);
  const homeCity={id:homeId, name:spec?.cityName || '', dwelling:homeDwellingName(state, spec) || '내 거처'};
  const partners=romanticPartners(state);
  const partner=activeAnnexPartner(state);
  const companion=activeAnnexCompanion(state);
  const roomLabel=annexRoomLabel(state);
  const dday=annexDaysTogether(state);
  const mode=partner ? 'romance' : companion ? 'housemate' : 'solo';

  const a=annexForDisplay(state);
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);
  const theme=ANNEX_THEME_BY_ID.get(a.theme) || ANNEX_THEMES[0];
  const giftHistory=partner ? giftHistoryForPerson(state, partner.name) : {tokens:[]};

  const ownedPets=roomPets || catRoster(state).filter(r=>r.owned);
  const pet=ownedPets.find(r=>r.species==='cat') || ownedPets[0] || null;
  const bagDishes=tableBagDishes(state);

  const slots=ANNEX_SLOTS.map(s=>{
    const locked=!slotUnlockedFor(s, companion, dday);
    const itemId=locked ? null : (a.slots?.[s.id] || null);
    const prop=itemId ? ANNEX_PROP_BY_ID.get(itemId) || null : null;
    const dish=itemId && !prop ? kitchenDishByItem.get(itemId) || null : null;
    const itemName=itemId ? annexTableItemName(itemId) : '';
    const slotProps=ANNEX_PROPS.filter(p=>p.slots.includes(s.id)).map(p=>({
      id:p.id,
      name:p.name,
      sub:p.note,
      file:p.file,
      cozy:p.cozy || 1,
      isKitchen:false,
      unlocked:annexPropUnlocked(state, p, companion),
      unlockLabel:p.unlockLabel,
    }));
    const items=s.id==='table' ? [...bagDishes, ...slotProps] : slotProps;
    return {...s, locked, itemId, itemName, prop, dish, items};
  });

  const tableSlot=slots.find(s=>s.id==='table');
  const tableDish=tableSlot?.dish ? {id:tableSlot.itemId, name:tableSlot.itemName, icon:kitchenIconPath(tableSlot.dish.icon)} : null;
  const claimedSet=new Set(a.claimedMilestones);
  const milestones=Array.from(annexMilestoneDays(dday), day=>{
    const reached=day<=dday, claimed=claimedSet.has(day);
    return {...annexMilestoneMeta(day,companion?.isRomantic===true),reached,claimed,claimable:reached && !claimed};
  });
  const claimable=milestones.filter(m=>m.claimable).map(m=>m.day);

  const cozy=annexCozyScore(state);
  const cozyInfo=annexCozyTier(cozy);
  const routineDoneToday=(a.lastRoutineDay ?? -1) >= today;
  const lastRoutineId=a.lastRoutineId || null;
  const prelimNoteClaimed=(a.lastNoteDay ?? -1) >= today;
  const diarySchedule=companion ? annexDiarySchedule(state,companion.name) : null;
  const voiceCtx=gatherAnnexVoiceContext(state, {
    companion,
    tod,
    tableDishName:tableDish?.name || '',
    claimable,
    noteAvailable:Boolean(companion && !prelimNoteClaimed && (diarySchedule.due || diaryEntry(a,today,companion.name))),
    homeCity,
    pet,
    slots,
    theme,
    cozyTier:cozyInfo,
    routineDoneToday,
    lastRoutineId,
  });
  const note=annexDailyNote(state, voiceCtx);
  const voiceMeta={
    companion,
    tod,
    tableDishName:tableDish?.name || '',
    claimable,
    noteAvailable:Boolean(note && !note.claimed),
    homeCity,
    voiceCtx,
  };
  const dynamicQuote=annexDynamicQuote(state, voiceMeta);
  const talkLines=annexTalkLines(state, voiceMeta);
  const activeAi=activeAnnexAiVoice(state, companion);
  const situationalRoutine=annexSituationalRoutine(state, {
    companion,
    voiceCtx,
    tableDish,
    claimable,
    cozyTier:cozyInfo,
    pet,
    routineDoneToday,
    lastRoutineId,
  });

  const savedMemories=(a.memories || [])
    .filter(m=>companion ? (!m.partner || m.partner===companion.name) : !m.partner)
    .map(m=>({...m, dayLabel:`D+${m.day}`, tag:MEM_TAG[m.kind] || '일상', auto:m.kind!=='memo'}));
  const autoEntries=autoAlbumEntries(state, companion, homeCity, milestones, savedMemories);
  const album=[...savedMemories, ...autoEntries].sort((x,y)=>(y.day - x.day));

  const checklist=vowPreparationChecklist(state);

  return {
    open:true,
    mode,
    roomLabel,
    dday,
    ddayLabel:mode==='romance' ? '함께한 지' : mode==='housemate' ? '함께 지낸 지' : '입주한 지',
    homeCity,
    block:yardBlock(state),
    atAnnexPlace:canEnterAnnexSceneHere(state),
    partners,
    partner,
    companion,
    playerSprite:typeof state?.player?.yardSprite==='string' && state.player.yardSprite ? state.player.yardSprite : null,
    roomPets,
    pet,
    tod,
    theme,
    themes:ANNEX_THEMES,
    timeModes:[
      {id:'morning', label:'아침'},
      {id:'sunset', label:'노을'},
      {id:'night-rain', label:'밤·비'},
    ],
    slots,
    tableDish,
    bagDishes,
    milestones,
    claimableMilestones:claimable,
    nextMilestone:milestones.find(m=>!m.reached).day,
    note,
    diarySchedule,
    diary:annexDiaryEntries(state,{open,companion,note,dday}),
    cozy,
    cozyMax:ANNEX_COZY_MAX,
    cozyTier:cozyInfo,
    quote:dynamicQuote,
    talkLines,
    situationalRoutine,
    aiVoice:{
      active:Boolean(activeAi),
      model:activeAi?.model || '',
      gist:activeAi?.gist || '',
      count:activeAi?.lines?.length || 0,
    },
    checklist,
    feastReady:checklist.every(c=>c.ok) && (a.vowCelebratedDay ?? -1) < today,
    feastDoneToday:(a.vowCelebratedDay ?? -1) >= today,
    routineDoneToday,
    lastRoutineId,
    focusActiveToday:(a.focusBuffDay ?? -1) === today,
    routineCount:a.routineCount || 0,
    tokens:giftHistory.tokens || [],
    memories:savedMemories,
    album,
    badge:annexBadgeCount(state),
  };
}
