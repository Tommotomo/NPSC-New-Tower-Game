// 안채 「내 방 / 우리 방(별채)」 핵심 규칙 (Phase 1 리뉴얼).
// 10층 공략 + 마을 거처 정착 시 해금. 혼자 살면 「내 방」, 연인·동거인과 함께 살면 「우리 방」으로 표기한다.
// 꾸미기(고양이방 방식 6슬롯+4테마+아늑함) · D+N 기념일 · 깜짝 쪽지 · 탁자 식사 · 자동 추억 앨범 · 동적 대사.
export const ANNEX_ENABLED = true;

import {
  ANNEX_COZY_MAX,
  ANNEX_COZY_TIERS,
  ANNEX_MEMO_MAX_LEN,
  ANNEX_MEMORY_LIMIT,
  ANNEX_MILESTONE_META,
  ANNEX_MILESTONE_SET,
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
import {giftHistoryForPerson} from './gift-system.js';
import {kitchenDishByItem,kitchenIconPath,kitchenQualityOf} from './kitchen-data.js';
import {changePlayResource,playResource} from './play-resources.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {homeCityId,homeCitySpec,homeDwellingName,isAtHomeCity} from './home-city.js';
import {labOpen,yardBlock,yardHome,yardOpen} from './yard.js';
import {adventureDay,worldTime,worldWeather} from './world-clock.js';
import {placeById} from './data.js';

export {
  ANNEX_COZY_MAX,
  ANNEX_COZY_TIERS,
  ANNEX_MEMO_MAX_LEN,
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

// 하루 1회 탁자 위 깜짝 쪽지 & 소박한 선물 풀 (경제 균형을 깨지 않는 실용품)
const SURPRISE_NOTES = Object.freeze([
  {
    text:(who,city)=>`아침 일찍 ${city || '장터'}에 들러 따뜻한 빵을 사 왔어. 식기 전에 같이 먹자.`,
    gift:{coins:4, label:'동화 4닢 · 아침 장보기 잔돈'},
  },
  {
    text:()=>'네 망토 소매 실밥이 풀려 있길래 꿰매 뒀어. 출발 전에 한 번 확인해 봐.',
    gift:{coins:5, label:'동화 5닢 · 정비 꾸러미'},
  },
  {
    text:()=>'창틀 꽃병 물을 새로 갈아 뒀어. 방에 들어오면 기분 좀 풀릴 거야.',
    gift:{hpPct:10, mpPct:10, label:'따뜻한 꽃차 (HP·MP +10%)'},
  },
  {
    text:(who,city)=>`오늘따라 ${city || '우리 동네'} 바람이 참 좋네. 다녀오면 차 한 잔 같이 하자.`,
    gift:{coins:6, label:'동화 6닢 · 비상금 주머니'},
  },
  {
    text:()=>'어제 방에서 나눈 이야기가 계속 생각났어. 오늘도 무사히 돌아와.',
    gift:{hpPct:15, label:'수제 주먹밥 (HP +15%)'},
  },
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
      quote:annexQuoteFor(name, stage),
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

export function activeAnnexPartner(state) {
  const partners=romanticPartners(state);
  if (!partners.length) return null;
  const saved=annexOf(state)?.partner;
  return partners.find(p=>p.name===saved) || partners[0];
}

// 연인이 있으면 연인, 없으면 함께 사는 사람(동거인), 둘 다 없으면 null(솔로).
export function activeAnnexCompanion(state) {
  const romantic=activeAnnexPartner(state);
  if (romantic) return romantic;
  const mate=yardHome(state)?.mate;
  if (!mate) return null;
  const days=homeSettledDays(state);
  return {
    name:mate,
    stage:'동거인',
    rank:1,
    score:0,
    daysTogether:days,
    milestones:{연인:null, 약혼자:null, 부부:null},
    quote:annexQuoteFor(mate, '동거인'),
    sprite:ANNEX_SPRITE_BY_NAME[mate] || null,
    isRomantic:false,
  };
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
  if (weather?.id==='rain' || time.period==='밤') return {...TOD_META['night-rain'], isOverride:false};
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

export function annexCozyScore(state) {
  const raw=annexOf(state) || initialAnnex();
  const a={...initialAnnex(), ...raw, slots:{...initialAnnex().slots, ...(raw.slots || {})}};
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

function nextMilestoneDay(days) {
  for (const m of ANNEX_MILESTONES) if (days < m) return m;
  return Math.ceil((days + 1) / 100) * 100;
}

function claimableMilestones(state, dday) {
  const claimed=new Set(annexOf(state)?.claimedMilestones || []);
  return ANNEX_MILESTONES.filter(m=>dday >= m && !claimed.has(m));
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

// ------------------------------------------------------------------ 동적 대사 · 깜짝 쪽지 · 자동 추억 앨범

function recentHighlightText(state) {
  const cleared=state?.tower?.clearedFloors || [];
  const top=cleared.length ? Math.max(...cleared) : 0;
  if (top >= 10) return `${top}층 돌파`;
  const place=placeById[state?.place]?.name;
  return place ? `${place} 여정` : '탑 등반';
}

export function annexDynamicQuote(state, {companion, tod, tableDishName, claimable, noteAvailable, homeCity}) {
  if (!companion) {
    if (tod.id==='night-rain') return `“창밖으로 빗소리가 잔잔하게 들린다. 벽난로 불을 쬐며 ${recentHighlightText(state)} 기록을 정리해 볼까.”`;
    if (tableDishName) return `“탁자에 올려 둔 ${tableDishName} 향이 방에 은은하게 퍼진다. 천천히 쉬어 가자.”`;
    return `“${homeCity?.name || '거처'}의 조용한 내 방이다. 차 한 잔 우려 마시며 숨을 고르기 좋다.”`;
  }
  if (claimable.length) {
    const m=claimable[claimable.length - 1];
    return companion.name==='편도아'
      ? `“벌써 D+${m}이에요. 오늘을 위해 작은 기념 선물을 준비해 뒀어요.”`
      : `“오늘로 벌써 D+${m}이네. 탑 얘긴 잠깐 내려놓고, 이 방에서 축하부터 하자.”`;
  }
  if (tableDishName) {
    return companion.isRomantic
      ? `“어, 탁자에 ${josa(tableDishName,'을','를')} 올려 뒀네. 식기 전에 나란히 앉아 나눠 먹자.”`
      : `“오, ${tableDishName}! 냄새 진짜 좋다. 같이 나눠 먹자고!”`;
  }
  if (noteAvailable) {
    return companion.isRomantic
      ? '“탁자 위에 작은 쪽지 남겨 뒀어. 잊기 전에 열어 봐.”'
      : '“탁자에 메모랑 작은 거 하나 올려 뒀어. 확인해 봐!”';
  }
  if (tod.id==='night-rain') {
    return companion.isRomantic
      ? `“비 오는 밤이라 방이 더 아늑하네. ${recentHighlightText(state)} 끝나고 고생 많았어.”`
      : '“밖에 비 꽤 온다. 오늘은 벽난로 앞에서 푹 쉬면서 정비하자고.”';
  }
  return companion.quote;
}

export function annexTalkLines(state, {companion, tod, tableDishName, homeCity}) {
  const high=recentHighlightText(state);
  if (!companion) {
    return [
      `${homeCity?.dwelling || '내 방'}의 벽난로가 조용히 타오른다.`,
      '창틀 너머 바람 소리를 들으며 잠시 숨을 고른다.',
    ];
  }
  const base=[
    companion.quote.replace(/^[“"]|[”"]$/gu,''),
    tod.id==='night-rain' ? '빗소리 들으면서 여기 있으니까 시간이 천천히 가는 기분이야.'
      : tod.id==='sunset' ? '창문으로 들어오는 노을빛이 방 바닥까지 길게 뻗었네.'
      : '아침 볕이 잘 들어서 방 안이 금방 따뜻해졌어.',
    `${high} 끝나고 돌아와 같이 쉬니까 훨씬 마음이 놓이네.`,
  ];
  if (tableDishName) base.unshift(`${tableDishName} 냄새가 너무 좋아. 지금 바로 같이 먹을까?`);
  if (companion.isRomantic) base.push(`어느새 D+${companion.daysTogether}이야. 이 방에 우리 물건이 하나씩 늘어가네.`);
  return base;
}

export function annexDailyNote(state) {
  if (!annexOpen(state)) return null;
  const comp=activeAnnexCompanion(state);
  if (!comp) return null;
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const a=annexOf(state) || initialAnnex();
  const claimed=(a.lastNoteDay ?? -1) >= today;
  const spec=homeCitySpec(state);
  const idx=hashSeed(`${state?.id || 'slot'}:${today}:${comp.name}:annex-note`) % SURPRISE_NOTES.length;
  const pick=SURPRISE_NOTES[idx];
  return {
    from:comp.name,
    day:today,
    claimed,
    text:pick.text(comp.name, spec?.cityName || ''),
    gift:pick.gift,
  };
}

function autoAlbumEntries(state, companion, homeCity) {
  const out=[];
  const settledAt=Number.isSafeInteger(state?.home?.settledAt) ? state.home.settledAt : 0;
  const settledDay=Math.floor(settledAt / (24 * 60)) + 1;
  out.push({
    id:'auto-home-settle',
    day:1,
    tag:'입주',
    auto:true,
    text:`${homeCity?.name || '마을'}의 ${homeCity?.dwelling || '거처'}에 첫 짐을 풀었다.`,
  });
  if (companion?.isRomantic) {
    for (const st of ROMANTIC_STAGES) {
      const d=companion.milestones?.[st];
      if (Number.isInteger(d)) {
        out.push({
          id:`auto-stage-${st}`,
          day:Math.max(1, d - settledDay + 1),
          tag:'기념일',
          auto:true,
          text:`${companion.name}과(와) ${st} 사이가 되었다.`,
        });
      }
    }
  }
  const cleared=state?.tower?.clearedFloors || [];
  for (const milestoneFloor of [10, 20, 30, 50, 75, 100, 150, 200]) {
    if (cleared.includes(milestoneFloor)) {
      out.push({
        id:`auto-floor-${milestoneFloor}`,
        day:Math.min(annexDaysTogether(state), Math.max(1, Math.round(milestoneFloor / 4))),
        tag:'모험',
        auto:true,
        text:companion
          ? `${companion.name}와 여정을 이어가며 탑 ${milestoneFloor}층을 돌파했다.`
          : `탑 ${milestoneFloor}층을 돌파하고 돌아와 방에서 숨을 골랐다.`,
      });
    }
  }
  return out;
}

const MEM_TAG = Object.freeze({
  anniv:'기념일',
  memo:'내 메모',
  tea:'일상',
  gear:'일상',
  meal:'식탁',
  note:'쪽지',
  scene:'일상',
  hearth:'일상',
});

export function annexBadgeCount(state) {
  if (!annexOpen(state)) return 0;
  const a=annexOf(state) || initialAnnex();
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const dday=annexDaysTogether(state);
  let count=0;
  if (claimableMilestones(state, dday).length > 0) count+=1;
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

export function selectAnnexPartner(state, name) {
  if (!annexOpen(state)) throw new Error('방이 아직 열리지 않았어.');
  const partners=romanticPartners(state);
  if (!partners.some(p=>p.name===name)) throw new Error('함께할 수 있는 연인이 아니야.');
  const a=ensureAnnex(state);
  a.partner=name;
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

// 탁자 위 깜짝 쪽지 읽기 & 소박한 선물 수령 (하루 1회, 0턴)
export function claimAnnexNote(state) {
  guardAnnex(state);
  const note=annexDailyNote(state);
  if (!note) throw new Error('지금은 탁자에 놓인 쪽지가 없어.');
  if (note.claimed) throw new Error('오늘 쪽지는 이미 확인했어.');
  const a=ensureAnnex(state);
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
  appendMemory(a, {day:annexDaysTogether(state), partner:note.from, kind:'note', text:`${note.from}의 쪽지: “${note.text}”`});
  return {ok:true, message:`${note.from}의 쪽지 확인 · ${g.label || '마음을 받았다'}`};
}

// D+N 기념일 축하 & 기념 보상 수령
export function claimAnnexMilestone(state, rawDay) {
  guardAnnex(state);
  const mark=Number(rawDay);
  if (!ANNEX_MILESTONE_SET.has(mark)) throw new Error('알 수 없는 기념일이야.');
  const dday=annexDaysTogether(state);
  if (dday < mark) throw new Error(`아직 D+${mark}에 도달하지 않았어.`);
  const a=ensureAnnex(state);
  if (a.claimedMilestones.includes(mark)) throw new Error(`D+${mark} 기념일은 이미 축하했어.`);
  a.claimedMilestones=[...a.claimedMilestones, mark].sort((x,y)=>x-y);

  const meta=ANNEX_MILESTONE_META[mark];
  const comp=activeAnnexCompanion(state);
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
  return {ok:true, message:comp?.isRomantic ? `${comp.name}과(와) 기념 만찬 완료 · 호감 +4 · HP/MP 회복` : '기념 만찬 완료 · HP/MP 회복'};
}

// 오늘의 일상 3택 1 (하루 1회, 0턴 · 아늑함 등급 보너스 연동)
export function doAnnexRoutine(state, routineId) {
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
  let sharedDish='';
  if (routineId==='tea') {
    const hp=playResource(state,'hp'), mp=playResource(state,'mp');
    const hpGain=hp.maximum ? changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * restRatio))) : 0;
    const mpGain=mp.maximum ? changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * restRatio))) : 0;
    const parts=[hpGain ? `HP +${hpGain}` : '', mpGain ? `MP +${mpGain}` : ''].filter(Boolean);
    if (parts.length) extraNote=' · '+parts.join(' ');
  } else if (routineId==='gear') {
    a.focusBuffDay=today;
    extraNote=tier.lv >= 2 ? ' · 오늘의 집중 +1 (아늑함 강화)' : ' · 오늘의 집중 +1';
  } else if (routineId==='meal') {
    const tableId=a.slots?.table;
    if (tableId && kitchenDishByItem.has(tableId)) sharedDish=annexTableItemName(tableId);
    const hp=playResource(state,'hp'), mp=playResource(state,'mp');
    const hpGain=hp.maximum ? changePlayResource(state,'hp',Math.max(1,Math.round(hp.maximum * (restRatio + 0.05)))) : 0;
    const mpGain=sharedDish && mp.maximum ? changePlayResource(state,'mp',Math.max(1,Math.round(mp.maximum * 0.1))) : 0;
    const parts=[hpGain ? `HP +${hpGain}` : '', mpGain ? `MP +${mpGain}` : ''].filter(Boolean);
    if (parts.length) extraNote=' · '+parts.join(' ');
    a.lastMealDay=today;
  }

  const partnerName=comp?.name || '';
  const memText=spec.memoryLine(partnerName, sharedDish);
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
    ? `${comp.name}과(와) ${label} 완료 · 호감 +2${extraNote}`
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

export function annexViewData(state) {
  const open=annexOpen(state);
  if (!open) return {open:false, partners:[], partner:null, companion:null, homeCity:null, roomLabel:'내 방'};
  const homeId=homeCityId(state);
  const spec=homeCitySpec(state);
  const homeCity={id:homeId, name:spec?.cityName || '', dwelling:homeDwellingName(state, spec) || '내 거처'};
  const partners=romanticPartners(state);
  const partner=activeAnnexPartner(state);
  const companion=activeAnnexCompanion(state);
  const roomLabel=annexRoomLabel(state);
  const dday=annexDaysTogether(state);
  const mode=partner ? 'romance' : companion ? 'housemate' : 'solo';

  const raw=annexOf(state) || initialAnnex();
  const a={...initialAnnex(), ...raw, slots:{...initialAnnex().slots, ...(raw.slots || {})}};
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const tod=annexTimeOfDay(state);
  const theme=ANNEX_THEME_BY_ID.get(a.theme) || ANNEX_THEMES[0];
  const giftHistory=partner ? giftHistoryForPerson(state, partner.name) : {tokens:[]};

  const ownedPets=catRoster(state).filter(r=>r.owned);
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
  const claimable=claimableMilestones(state, dday);
  const claimedSet=new Set(a.claimedMilestones || []);
  const milestones=ANNEX_MILESTONES.map(m=>({
    ...ANNEX_MILESTONE_META[m],
    reached:dday >= m,
    claimed:claimedSet.has(m),
    claimable:dday >= m && !claimedSet.has(m),
  }));

  const note=annexDailyNote(state);
  const cozy=annexCozyScore(state);
  const cozyInfo=annexCozyTier(cozy);
  const dynamicQuote=annexDynamicQuote(state, {
    companion,
    tod,
    tableDishName:tableDish?.name || '',
    claimable,
    noteAvailable:Boolean(note && !note.claimed),
    homeCity,
  });
  const talkLines=annexTalkLines(state, {companion, tod, tableDishName:tableDish?.name || '', homeCity});

  const savedMemories=(a.memories || [])
    .filter(m=>companion ? (!m.partner || m.partner===companion.name) : !m.partner)
    .map(m=>({...m, tag:MEM_TAG[m.kind] || '일상', auto:m.kind!=='memo'}));
  const autoEntries=autoAlbumEntries(state, companion, homeCity);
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
    nextMilestone:nextMilestoneDay(dday),
    note,
    cozy,
    cozyMax:ANNEX_COZY_MAX,
    cozyTier:cozyInfo,
    quote:dynamicQuote,
    talkLines,
    checklist,
    feastReady:checklist.every(c=>c.ok) && (a.vowCelebratedDay ?? -1) < today,
    feastDoneToday:(a.vowCelebratedDay ?? -1) >= today,
    routineDoneToday:(a.lastRoutineDay ?? -1) >= today,
    lastRoutineId:a.lastRoutineId || null,
    focusActiveToday:(a.focusBuffDay ?? -1) === today,
    routineCount:a.routineCount || 0,
    tokens:giftHistory.tokens || [],
    memories:savedMemories,
    album,
    badge:annexBadgeCount(state),
  };
}
