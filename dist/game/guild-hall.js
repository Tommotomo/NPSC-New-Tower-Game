// 등반자 길드 대메뉴 회관 엔진 (GUILD-HALL-PLAN.md v1.1).
// 공적 점수·등반패 4등급, 휴게실 설비 5종, 4탭 다인원 캐스트 선발, 27인 동향 레이더, 소모임 드레스코드, 벽걸이 액자.
import {placeById} from './data.js';
import {combatEngaged} from './combat-rules.js';
import {adventureDay} from './world-clock.js';
import {characterAffinities} from './affinity.js';
import {partyRoster,travellingParty} from './party.js';
import {npcActivityContext,npcOnActivity,npcTrainingRequirements} from './npc-activities.js';
import {npcProgress} from './npc-progression.js';
import {WARDROBE_NPC_HEADS,wardrobeOutfitById} from './wardrobe-data.js';
import {normalizeLook,wardrobeCollectedCount} from './wardrobe-state.js';
import {npcLook} from './wardrobe-npc.js';
import {npcZoneLook,playerZoneLook} from './wardrobe-zones.js';
import {GUILD_BRANCHES,guildBranchById} from './guild-data.js';
import {currentGuildBranch,guildBadge,guildCounterView,guildLedger,guildStipend,hashSeed,initialGuild} from './guild.js';
import {activeExpeditionView,expeditionLedger,expeditionPostings} from './guild-expedition.js';
import {gazetteDeskView} from './guild-gazette.js';
import {visibleBoardQuests} from './board-quests.js';
import {
  GUILD_BELL_TITLE,GUILD_CLUB_DRESSCODES,GUILD_CLUB_TITLE,GUILD_CLUB_TITLE_AT,
  GUILD_FRAME_ACTORS_MAX,GUILD_FRAME_TITLE_MAX,GUILD_HALL_PROPS,GUILD_HALL_TABS,
  GUILD_LEGACY_TAB_MAP,GUILD_PASS_RANKS,LOUNGE_PAIR_BANTERS,SNAPSHOT_BACKDROPS,
  guildPropById,hasGuildPigeonPerch,validGuildHall,
} from './guild-hall-data.js';

export {GUILD_HALL_TABS,GUILD_LEGACY_TAB_MAP,validGuildHall,hasGuildPigeonPerch};

export const GUILD_HALL_ACTIONS = Object.freeze([
  'guild-prop-buy',
  'guild-prop-toggle',
  'guild-invite',
  'guild-club-claim',
  'guild-title-wear',
  'guild-frame-save',
  'guild-frame-clear',
  'guild-hall-theme',
]);

const CAST_NAMES = Object.freeze(Object.keys(WARDROBE_NPC_HEADS));
const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const dayOf = state => state?.clock ? adventureDay(state.clock) + 1 : 1;

export function insideOuterDungeonState(state) {
  const od = state?.field?.outerDungeons;
  return Boolean(plain(od) && Object.values(od).some(entry => plain(entry) && entry.inside === true));
}

export function guildHallBlock(state) {
  if (!state) return '기록을 먼저 불러와 줘.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전 중에는 길드 정비를 할 수 없어.';
  if (insideOuterDungeonState(state)) return '바깥 던전 안에서는 열람만 할 수 있어.';
  const floor = placeById[state.place]?.towerFloor;
  if ((Number.isInteger(floor) && floor >= 1) || state.place === 'forestEntrance') {
    return '탑 안에서는 열람과 모의전만 할 수 있어. 0층이나 마을에서 정비할 수 있어.';
  }
  return '';
}

export function guildHallState(state) {
  const h = state?.field?.guild?.hall;
  return plain(h) && validGuildHall(h) ? h : {};
}

function ensureGuildHall(state) {
  if (!state.field.guild) state.field.guild = initialGuild();
  if (!plain(state.field.guild.hall)) state.field.guild.hall = {};
  return state.field.guild.hall;
}

function cleanGuildHall(state) {
  const h = state?.field?.guild?.hall;
  if (!plain(h)) return;
  for (const key of Object.keys(h)) {
    const val = h[key];
    if (val === undefined || val === null || (Array.isArray(val) && val.length === 0) || (key === 'theme' && val === 'day')) {
      delete h[key];
    }
  }
  if (!Object.keys(h).length) delete state.field.guild.hall;
}

// 현재 위치에 따른 유효 지부 맥락 (지부 도시 = 현장, 기타 마을 = 본부/주거지부 원격 연락망, 탑/던전 = 열람 전용).
export function effectiveGuildContext(state) {
  const direct = currentGuildBranch(state);
  const block = guildHallBlock(state);
  if (direct) {
    return {branch:direct, atBranch:true, remote:false, pigeon:true, block, readOnly:Boolean(block)};
  }
  const homeCity = state?.home?.city || state?.player?.homeCity || '';
  const fallback = GUILD_BRANCHES.find(b => b.place === homeCity) || guildBranchById.get('hq') || GUILD_BRANCHES[0];
  const pigeon = hasGuildPigeonPerch(state) && !block;
  return {branch:fallback, atBranch:false, remote:true, pigeon, block, readOnly:Boolean(block)};
}

// ---------------------------------------------------------------- 공적 & 등반패 4단계 승급
export function guildMeritView(state) {
  const g = state?.field?.guild;
  const stamps = Array.isArray(g?.stamps) ? g.stamps.length : 0;
  const rescues = guildLedger(state).done.size;
  const expDoneMap = expeditionLedger(state).done;
  const expeditions = expDoneMap.size;
  let overseas = 0;
  for (const info of expDoneMap.values()) if (info.kind === 'overseas') overseas++;
  const articles = (g?.gazette?.articles || []).filter(a => a.status === 'submitted').length;
  const stipendPaid = Array.isArray(g?.stipend?.paid) ? g.stipend.paid.length : 0;

  const score = stamps * 15 + rescues * 20 + expeditions * 20 + articles * 10 + Math.floor(stipendPaid / 10) * 10;
  let rank = GUILD_PASS_RANKS[0];
  for (const r of GUILD_PASS_RANKS) if (score >= r.minScore) rank = r;
  const nextRank = GUILD_PASS_RANKS.find(r => r.minScore > score) || null;
  const span = nextRank ? nextRank.minScore - rank.minScore : 1;
  const progressPct = nextRank ? Math.max(0, Math.min(100, Math.round((score - rank.minScore) * 100 / span))) : 100;

  return {
    score,
    rank,
    nextRank,
    progressPct,
    breakdown:{stamps, rescues, expeditions, overseas, articles, stipendPaid},
  };
}

// ---------------------------------------------------------------- 설비 · 기념 가구
function propUnlockedFree(prop, merit) {
  if (prop.reqKind === 'overseas') return merit.breakdown.overseas >= (prop.reqCount || 2);
  if (prop.reqKind === 'rescue') return merit.breakdown.rescues >= (prop.reqCount || 5);
  return false;
}

function propRequirementCheck(state, prop, merit) {
  if (prop.reqKind === 'rank') {
    const req = GUILD_PASS_RANKS.find(r => r.id === prop.reqRank);
    const ok = req ? merit.score >= req.minScore : true;
    return {ok, label:req ? `${req.name}(${req.minScore}점) 필요` : ''};
  }
  if (prop.reqKind === 'overseas') {
    const ok = merit.breakdown.overseas >= prop.reqCount;
    return {ok, label:`해외 합동 원정 ${merit.breakdown.overseas}/${prop.reqCount}편`};
  }
  if (prop.reqKind === 'rescue') {
    const ok = merit.breakdown.rescues >= prop.reqCount;
    return {ok, label:`구조 의뢰 완수 ${merit.breakdown.rescues}/${prop.reqCount}건`};
  }
  if (prop.reqKind === 'wardrobe') {
    const count = wardrobeCollectedCount(state);
    return {ok:count >= prop.reqCount, label:`의상실 도감 ${count}/${prop.reqCount}벌`};
  }
  return {ok:true, label:''};
}

export function guildHallPropsView(state) {
  const merit = guildMeritView(state);
  const hall = guildHallState(state);
  const ownedSet = new Set(hall.props || []);
  const activeSet = new Set(hall.activeProps || []);
  const block = guildHallBlock(state);
  const coins = state?.field?.coins ?? 0;

  return GUILD_HALL_PROPS.map(prop => {
    const free = propUnlockedFree(prop, merit);
    const owned = ownedSet.has(prop.id) || free;
    const active = owned && (ownedSet.has(prop.id) ? activeSet.has(prop.id) : (!hall.props?.includes(prop.id) || activeSet.has(prop.id)));
    const req = propRequirementCheck(state, prop, merit);
    const canBuy = !owned && !block && req.ok && coins >= prop.cost;
    const blockReason = owned ? '' : block || (!req.ok ? req.label : coins < prop.cost ? '동화가 모자라다' : '');
    return {...prop, owned, active, free, reqMet:req.ok, reqLabel:req.label, canBuy, blockReason};
  });
}

export function activeGuildPropIds(state) {
  return new Set(guildHallPropsView(state).filter(p => p.active).map(p => p.id));
}

export function invitedTodayNames(state) {
  const inv = guildHallState(state).invitedToday;
  return inv && inv.day === dayOf(state) && Array.isArray(inv.names) ? inv.names : [];
}

// ---------------------------------------------------------------- 다인원 캐스트 선발 (4개 탭)
function npcCurrentGuildTop(state, name) {
  const look = npcZoneLook(state, name, 'guild') || npcLook(state, name);
  return look?.top || null;
}

export function guildLoungeCast(state) {
  const {branch} = effectiveGuildContext(state);
  const merit = guildMeritView(state);
  const maxPeople = merit.rank.maxLounge; // 5 ~ 7 (나 포함)
  const party = travellingParty(state).filter(n => n !== state?.player?.name && Object.hasOwn(WARDROBE_NPC_HEADS, n));
  const invited = invitedTodayNames(state).filter(n => !party.includes(n) && !npcOnActivity(state, n));
  const regularsAll = (branch?.regulars || []).map(([name, why]) => ({name, why}))
    .filter(r => Object.hasOwn(WARDROBE_NPC_HEADS, r.name) && !party.includes(r.name) && !invited.includes(r.name) && !npcOnActivity(state, r.name));

  // 날짜 기준으로 상주 단골 순서를 부드럽게 회전해 매일 조금씩 다른 조합을 보여 준다.
  const seed = hashSeed(state?.id || 'slot', 'guild-lounge', branch?.id || 'hq', dayOf(state));
  const regulars = regularsAll.slice().sort((a, b) => hashSeed(seed, a.name) - hashSeed(seed, b.name));

  const npcs = [];
  const push = (name, roleTag, why = '') => {
    if (npcs.length >= maxPeople - 1) return;
    if (!name || npcs.some(item => item.name === name)) return;
    npcs.push({name, roleTag, why});
  };

  for (const name of party) push(name, 'party', '현재 동행 중');
  for (const name of invited) push(name, 'invited', '다과 초대로 휴게실 방문');
  for (const reg of regulars) push(reg.name, 'regular', reg.why);

  // 자리가 남으면 옷을 입혀 둔(길드·원정 또는 기본) 타 지부 동료가 마실 손님으로 들른다.
  if (npcs.length < maxPeople - 1) {
    const dressed = CAST_NAMES.filter(name => !npcOnActivity(state, name) && Boolean(npcZoneLook(state, name, 'guild')))
      .sort((a, b) => hashSeed(seed, 'visit', a) - hashSeed(seed, 'visit', b));
    for (const name of dressed) push(name, 'visitor', '맞춰 준 옷 차림으로 마실 방문');
  }

  return {branch, maxPeople, player:true, npcs};
}

export function guildBriefingCast(state, selectedItem = null) {
  const {branch} = effectiveGuildContext(state);
  const npcs = [];
  const push = (name, spot, line = '') => {
    if (!name || !Object.hasOwn(WARDROBE_NPC_HEADS, name) || npcs.some(x => x.name === name)) return;
    npcs.push({name, spot, line});
  };

  if (selectedItem?.expedition) {
    const e = selectedItem.expedition;
    push(e.leader, 'mapLeft', `「${e.title}」 — ${e.floorName} 경로를 짚어 보자.`);
    if (e.companion) push(e.companion, 'mapRight', '보급 지점과 퇴로부터 맞춰 둘게.');
  } else if (selectedItem?.rescue) {
    const r = selectedItem.rescue;
    if (!r.solo && r.partner) push(r.partner, 'mapLeft', `${r.floorName} ${r.kindName}… 내 방식으로 길을 열게.`);
  } else if (selectedItem?.offer) {
    const appraiser = (branch?.regulars || []).map(([n]) => n).find(n => Object.hasOwn(WARDROBE_NPC_HEADS, n) && !npcOnActivity(state, n)) || '주연호';
    push(appraiser, 'scales', `「${selectedItem.offer.name}」, 이번 주 길드 세 배 수매 품목이야.`);
  }

  // 나머지 배경 단골 1~2인(게시판 앞·수매대 앞)
  const regs = (branch?.regulars || []).map(([n]) => n).filter(n => Object.hasOwn(WARDROBE_NPC_HEADS, n) && !npcOnActivity(state, n));
  if (regs[0]) push(regs[0], 'pinboard', '');
  if (regs[1]) push(regs[1], 'dailyboard', '');
  if (!npcs.some(n => n.spot === 'scales')) push(regs[2] || '편도아', 'scales', '');

  return {branch, player:true, npcs:npcs.slice(0, 5)};
}

export function guildTrainingCast(state) {
  const {branch} = effectiveGuildContext(state);
  const party = travellingParty(state).filter(n => n !== state?.player?.name && Object.hasOwn(WARDROBE_NPC_HEADS, n));
  const readyNames = CAST_NAMES.filter(n => !party.includes(n) && !npcOnActivity(state, n) && npcTrainingRequirements(state, n).ready.ready);
  const martialFallback = ['강서하','위재이','차무연','사현서','백해든','사공묵'].filter(n => !party.includes(n) && !npcOnActivity(state, n));
  const npcs = [];
  const spots = ['dummyTop', 'dummyBottom', 'arenaLeft', 'arenaRight', 'chalkboard'];
  for (const name of [...party, ...readyNames, ...martialFallback]) {
    if (npcs.length >= 5) break;
    if (npcs.some(x => x.name === name)) continue;
    npcs.push({name, spot:spots[npcs.length] || 'arenaLeft', roleTag:party.includes(name) ? 'party' : readyNames.includes(name) ? 'ready' : 'regular'});
  }
  return {branch, player:true, npcs};
}

export function guildPressCast(state) {
  const {branch} = effectiveGuildContext(state);
  const articles = state?.field?.guild?.gazette?.articles || [];
  const recentInterviewee = [...articles].reverse().map(a => a?.person).find(n => n && Object.hasOwn(WARDROBE_NPC_HEADS, n) && !npcOnActivity(state, n));
  const npcs = [];
  const push = (name, spot) => {
    if (!name || !Object.hasOwn(WARDROBE_NPC_HEADS, name) || npcOnActivity(state, name) || npcs.some(x => x.name === name)) return;
    npcs.push({name, spot});
  };
  push('주연호', 'counter');
  push('위새봄', 'pressdesk');
  push(recentInterviewee || '원새벽', 'newsstand');
  push('채이레', 'bookshelf');
  for (const [reg] of branch?.regulars || []) {
    if (npcs.length >= 4) break;
    push(reg, npcs.length % 2 ? 'newsstand' : 'pressdesk');
  }
  return {branch, player:true, npcs};
}

// ---------------------------------------------------------------- 소모임 드레스코드 & 만담 도감
export function guildClubCodexView(state, loungeNames = null) {
  const present = new Set(loungeNames || guildLoungeCast(state).npcs.map(n => n.name));
  const seen = new Set(guildHallState(state).seenBanters || []);
  const playerTop = playerZoneLook(state, 'guild')?.on ? playerZoneLook(state, 'guild').top : null;

  const clubs = GUILD_CLUB_DRESSCODES.map(club => {
    const matchingMembers = club.members.filter(name => present.has(name) && club.tops.includes(npcCurrentGuildTop(state, name)));
    const playerMatching = Boolean(playerTop && club.tops.includes(playerTop));
    const readyNow = matchingMembers.length >= 2 || (matchingMembers.length >= 1 && playerMatching);
    const unlocked = seen.has(club.id);
    return {
      ...club,
      unlocked,
      readyNow,
      matchingMembers,
      playerMatching,
    };
  });

  const unlockedCount = clubs.filter(c => c.unlocked).length;
  const pairUnlockedCount = LOUNGE_PAIR_BANTERS.filter(p => seen.has(p.id)).length;
  return {
    clubs,
    unlockedCount,
    totalClubs:GUILD_CLUB_DRESSCODES.length,
    titleUnlocked:unlockedCount >= GUILD_CLUB_TITLE_AT,
    pairUnlockedCount,
    totalPairs:LOUNGE_PAIR_BANTERS.length,
  };
}

// ---------------------------------------------------------------- 27인 동향 레이더 & 단일 인물 요약
const BRANCH_OF_NPC = (() => {
  const map = new Map();
  for (const br of GUILD_BRANCHES) {
    for (const [name, why] of br.regulars) {
      if (!map.has(name)) map.set(name, {branch:br, why});
    }
  }
  return map;
})();

export function guildNpcFocusSummary(state, name) {
  if (!name || !Object.hasOwn(WARDROBE_NPC_HEADS, name)) return null;
  const aff = characterAffinities(state).get(name);
  const inParty = travellingParty(state).includes(name);
  const act = npcActivityContext(state, name);
  const busy = npcOnActivity(state, name);
  const prog = npcProgress(state, name);
  const reg = BRANCH_OF_NPC.get(name) || null;
  const {branch:hereBranch} = effectiveGuildContext(state);
  const isInvited = invitedTodayNames(state).includes(name);
  const guildLook = npcZoneLook(state, name, 'guild');
  const whereLabel = inParty ? '현재 동행 중'
    : busy ? `독립 활동 중${act.current?.remainingMinutes ? ` (${act.current.remainingMinutes}분 남음)` : ''}`
    : isInvited ? `${hereBranch?.name || '휴게실'} 다과 손님`
    : reg ? `${reg.branch.name} 단골`
    : '탑 안팎 순회 중';
  return {
    name,
    score:aff?.score ?? 0,
    stage:aff?.confirmed || aff?.stage || '미조우',
    level:prog?.level || 1,
    branchName:reg?.branch.name || '자유 이동',
    why:reg?.why || '',
    whereLabel,
    dressedOutfitName:guildLook?.top ? (wardrobeOutfitById.get(guildLook.top)?.name || '') : '',
  };
}

export function guildRosterRadar(state) {
  const affinities = characterAffinities(state);
  const roster = partyRoster(state);
  const travelling = new Set(roster.travellers);
  const known = new Set(roster.known);
  const invited = new Set(invitedTodayNames(state));
  const {branch:hereBranch} = effectiveGuildContext(state);
  const branchOfNpc = BRANCH_OF_NPC;

  return CAST_NAMES.map(name => {
    const aff = affinities.get(name);
    const score = aff?.score ?? 0;
    const met = Boolean(aff) || known.has(name) || travelling.has(name);
    const inParty = travelling.has(name);
    const act = npcActivityContext(state, name);
    const busy = npcOnActivity(state, name);
    const train = npcTrainingRequirements(state, name);
    const prog = npcProgress(state, name);
    const reg = branchOfNpc.get(name) || null;
    const atHere = Boolean(reg && reg.branch.id === hereBranch?.id && !busy && !inParty);
    const guildLook = npcZoneLook(state, name, 'guild');
    const baseLook = npcLook(state, name);
    const whereLabel = inParty ? '현재 동행 중'
      : busy ? `독립 활동 중${act.current?.remainingMinutes ? ` (${act.current.remainingMinutes}분 남음)` : ''}`
      : invited.has(name) ? `${hereBranch?.name || '휴게실'} 다과 손님`
      : reg ? `${reg.branch.name} 단골`
      : '탑 안팎 순회 중';

    return {
      name,
      met,
      score,
      stage:aff?.stage || '미조우',
      level:prog?.level || 1,
      mastery:prog?.mastery || 0,
      inParty,
      busy,
      invited:invited.has(name),
      atHere,
      branchId:reg?.branch.id || null,
      branchName:reg?.branch.name || '자유 이동',
      why:reg?.why || '',
      whereLabel,
      trainingReady:Boolean(train?.ready?.ready),
      trainingCount:train?.ready?.count || 0,
      trainingRequired:train?.ready?.required || 3,
      trainingLabel:train?.profile?.trainingLabel || '',
      dressed:Boolean(guildLook || baseLook),
      dressedOutfitName:guildLook?.top ? (wardrobeOutfitById.get(guildLook.top)?.name || '') : '',
    };
  }).sort((a, b) =>
    Number(b.inParty) - Number(a.inParty)
    || Number(b.invited) - Number(a.invited)
    || Number(b.atHere) - Number(a.atHere)
    || Number(b.trainingReady) - Number(a.trainingReady)
    || b.score - a.score
    || a.name.localeCompare(b.name, 'ko'));
}

// ---------------------------------------------------------------- 상단/좌측 메뉴 배지 합산
export function guildNavSummary(state) {
  const pin = guildBadge(state);
  const stipend = guildStipend(state);
  const stipendDue = stipend.floors.length > 0 ? 1 : 0;
  const view = guildCounterView(state);
  const purchaseReady = currentGuildBranch(state) && view.purchase.offers.some(o => o.max > 0) ? 1 : 0;
  const dailyReady = visibleBoardQuests(state).some(q => q.place === state.place && state.field?.quests?.[q.id] === 'ready') ? 1 : 0;
  const trainingReady = CAST_NAMES.some(n => travellingParty(state).includes(n) && npcTrainingRequirements(state, n).ready.ready) ? 1 : 0;
  const desk = gazetteDeskView(state);
  const gazetteDraft = currentGuildBranch(state) && desk.assignments.some(a => a.article?.status === 'interviewed') ? 1 : 0;

  const total = pin + stipendDue + purchaseReady + dailyReady + trainingReady + gazetteDraft;
  const hint = pin ? '붉은 핀'
    : stipendDue ? '수당 정산'
    : dailyReady ? '의뢰 완료'
    : gazetteDraft ? '원고 제출'
    : purchaseReady ? '수매 납품'
    : trainingReady ? '수련 가능'
    : '';
  return {
    total,
    hint,
    byTab:{
      lounge:0,
      board:pin + purchaseReady + dailyReady,
      training:trainingReady,
      press:stipendDue + gazetteDraft,
    },
  };
}

// ---------------------------------------------------------------- 0턴 회관 행동 처리
export function performGuildHallAction(state, {type, id = '', choice = '', form = {}} = {}) {
  const block = guildHallBlock(state);
  if (block) throw new Error(block);
  const hall = ensureGuildHall(state);
  const merit = guildMeritView(state);

  if (type === 'guild-prop-buy') {
    const prop = guildPropById.get(id);
    if (!prop) throw new Error('없는 휴게실 설비야.');
    const propsView = guildHallPropsView(state).find(p => p.id === id);
    if (propsView?.owned) throw new Error('이미 갖춘 설비야.');
    if (!propsView?.reqMet) throw new Error(`아직 조건이 모자라 (${propsView?.reqLabel || '선행 조건 필요'}).`);
    if ((state.field?.coins ?? 0) < prop.cost) throw new Error('동화가 모자라.');
    state.field.coins -= prop.cost;
    hall.props = [...new Set([...(hall.props || []), id])];
    hall.activeProps = [...new Set([...(hall.activeProps || []), id])];
    cleanGuildHall(state);
    return {text:`휴게실에 「${prop.name}」을 들여놓았다.`, extra:{}, silent:true};
  }

  if (type === 'guild-prop-toggle') {
    const propsView = guildHallPropsView(state).find(p => p.id === id);
    if (!propsView?.owned) throw new Error('먼저 설비를 해금해 줘.');
    const ownedList = [...new Set([...(hall.props || []), id])];
    const activeSet = new Set(hall.activeProps || ownedList.filter(pid => pid !== id));
    if (propsView.active) activeSet.delete(id);
    else activeSet.add(id);
    hall.props = ownedList;
    hall.activeProps = [...activeSet];
    cleanGuildHall(state);
    return {text:`「${propsView.name}」 배치를 ${activeSet.has(id) ? '켰다' : '껐다'}.`, extra:{}, silent:true};
  }

  if (type === 'guild-invite') {
    if (!Object.hasOwn(WARDROBE_NPC_HEADS, id)) throw new Error('초대할 수 있는 고정 인물이 아니야.');
    if (travellingParty(state).includes(id)) throw new Error(`${id}은 이미 동행 중이야.`);
    if (npcOnActivity(state, id)) throw new Error(`${id}은 지금 독립 활동 중이라 부를 수 없어.`);
    const score = characterAffinities(state).get(id)?.score ?? 0;
    if (score < 60) throw new Error(`${id}을 다과에 초대하려면 신뢰(호감도)가 60 이상이어야 해 (지금 ${score}).`);
    const hasTea = activeGuildPropIds(state).has('tea-samovar') || merit.score >= 60;
    if (!hasTea) throw new Error('황동 대형 차주전자를 들이거나 은패로 승급하면 타 지부 동료를 다과에 초대할 수 있어.');
    const today = dayOf(state);
    const cur = invitedTodayNames(state);
    if (cur.includes(id)) throw new Error(`${id}은 이미 오늘 휴게실에 와 있어.`);
    if (cur.length >= merit.rank.invites) throw new Error(`다과 초대는 하루 최대 ${merit.rank.invites}명까지야.`);
    hall.invitedToday = {day:today, names:[...cur, id]};
    cleanGuildHall(state);
    return {text:`${id}에게 전갈을 보내 오늘 휴게실 다과 자리로 초대했다.`, extra:{}, silent:true};
  }

  if (type === 'guild-club-claim') {
    const codex = guildClubCodexView(state);
    const club = codex.clubs.find(c => c.id === id);
    if (!club) throw new Error('없는 소모임 분과야.');
    if (club.unlocked) throw new Error('이미 기록한 소모임 만담이야.');
    if (!club.readyNow) throw new Error(`먼저 분과 단원에게 드레스코드(${club.dressHint})를 입혀 휴게실에 모아 줘.`);
    hall.seenBanters = [...new Set([...(hall.seenBanters || []), club.id])];
    cleanGuildHall(state);
    return {text:`「${club.name}」 드레스코드 회합 만담을 도감에 수록했다! 다음 호 길드 회보 「휴게실 동정」에도 실린다.`, extra:{}, silent:true};
  }

  if (type === 'guild-title-wear') {
    const codex = guildClubCodexView(state);
    let title = '';
    if (id === 'bell') {
      if (merit.rank.id !== 'bell') throw new Error('종루패(공적 300점)에 올라야 달 수 있는 칭호야.');
      title = GUILD_BELL_TITLE;
    } else if (id === 'club') {
      if (!codex.titleUnlocked) throw new Error(`소모임 분과를 ${GUILD_CLUB_TITLE_AT}곳 이상 달성해야 달 수 있어.`);
      title = GUILD_CLUB_TITLE;
    } else throw new Error('없는 칭호야.');
    if (!state.player.sheet) state.player.sheet = {};
    const removing = state.player.sheet.title === title;
    state.player.sheet = {...state.player.sheet, title:removing ? '' : title};
    cleanGuildHall(state);
    return {text:removing ? `칭호 「${title}」을 내렸다.` : `칭호 「${title}」을 달았다.`, extra:{}, silent:true};
  }

  if (type === 'guild-hall-theme') {
    if (choice === 'lantern-night' && merit.rank.id !== 'bell') throw new Error('밤 등불 조명은 종루패 달성 시 열린다.');
    hall.theme = choice === 'lantern-night' ? 'lantern-night' : 'day';
    cleanGuildHall(state);
    return {text:hall.theme === 'lantern-night' ? '휴게실에 밤 등불 조명을 켰다.' : '휴게실을 기본 낮 조명으로 돌렸다.', extra:{}, silent:true};
  }

  if (type === 'guild-frame-save') {
    const slot = Number(id);
    if (!Number.isInteger(slot) || slot < 0 || slot >= merit.rank.frames) throw new Error('걸 수 없는 액자 자리야.');
    const backdrop = SNAPSHOT_BACKDROPS.some(b => b.id === form?.backdrop) ? form.backdrop : 'guild-lounge';
    const title = [...String(form?.title ?? '').replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()].slice(0, GUILD_FRAME_TITLE_MAX).join('').trim() || `기념 스냅샷 ${slot + 1}`;
    const rawActors = Array.isArray(form?.actors) ? form.actors.slice(0, GUILD_FRAME_ACTORS_MAX) : [];
    if (!rawActors.length) throw new Error('액자에 담을 인물을 한 명 이상 배치해 줘.');
    const actors = rawActors.map(a => {
      const who = typeof a?.who === 'string' && (a.who === '' || Object.hasOwn(WARDROBE_NPC_HEADS, a.who)) ? a.who : '';
      const x = Math.round(Math.max(24, Math.min(528, Number(a?.x) || 276)));
      const y = Math.round(Math.max(96, Math.min(316, Number(a?.y) || 220)));
      const dir = Math.max(0, Math.min(7, Number(a?.dir) | 0));
      const anim = ['idle','walk','act'].includes(a?.anim) ? a.anim : 'idle';
      const frame = Math.max(0, Math.min(3, Number(a?.frame) | 0));
      const baseLook = who ? (npcZoneLook(state, who, 'guild') || npcLook(state, who)) : (playerZoneLook(state, 'guild').on ? playerZoneLook(state, 'guild') : null);
      const norm = baseLook ? normalizeLook(baseLook) : null;
      const look = norm ? {hat:norm.hat, top:norm.top, bottom:norm.bottom, dye:norm.dye, hatOff:norm.hatOff} : null;
      return {who, x, y, dir, anim, frame, ...(look ? {look} : {})};
    });
    const frames = [...(hall.frames || [])];
    while (frames.length <= slot) frames.push(null);
    frames[slot] = {title, backdrop, actors};
    while (frames.length && frames.at(-1) === null) frames.pop();
    hall.frames = frames;
    cleanGuildHall(state);
    return {text:`휴게실 벽 ${slot + 1}번 액자에 「${title}」 스냅샷을 걸었다.`, extra:{}, silent:true};
  }

  if (type === 'guild-frame-clear') {
    const slot = Number(id);
    const frames = [...(hall.frames || [])];
    if (!Number.isInteger(slot) || slot < 0 || !frames[slot]) throw new Error('비어 있는 액자야.');
    const oldTitle = frames[slot].title;
    frames[slot] = null;
    while (frames.length && frames.at(-1) === null) frames.pop();
    hall.frames = frames;
    cleanGuildHall(state);
    return {text:`「${oldTitle}」 액자를 내렸다.`, extra:{}, silent:true};
  }

  throw new Error('알 수 없는 길드 회관 행동이야.');
}

export function recordPairBanterSeen(state, pairId) {
  if (!state?.field || !LOUNGE_PAIR_BANTERS.some(p => p.id === pairId)) return false;
  const hall = ensureGuildHall(state);
  if ((hall.seenBanters || []).includes(pairId)) return false;
  hall.seenBanters = [...(hall.seenBanters || []), pairId];
  cleanGuildHall(state);
  return true;
}
