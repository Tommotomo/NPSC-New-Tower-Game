import {cityNpc,cityNpcHere} from './city-npcs.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {towerNpcs} from './tower-npc-data.js';
import {npcServices,applyNpcService,foundButton} from './tower-npc-services.js';
import {combatEngaged} from './combat-rules.js';
import {towerNpcReunionMailGreeting} from './mail.js';

const floorInfo = new Map(TOWER_FLOORS.map(entry => [entry.floor, entry]));
const forestFloors = TOWER_FLOORS.filter(entry => entry.zoneId === 'Z01').map(entry => entry.floor);
const stopRanges = [[1,3],[4,6],[7,10]];
const merchantId = 'NPC01';
const merchantName = '마고';
const cartSign = '넓은 갈림길의 짐수레 바퀴 밑에 작은 쐐기가 박혀 있다. 펼친 차양 끝에서 생선 모양 풍경이 울린다.';

export const NPC_ROOM_TRIP_MINUTES = 10;

// 각 탑 전용 NPC가 머무는 본길 옆 곁 공간. 곁방과 마찬가지로 본길에서 따로 들고 난다.
const NPC_ROOMS = Object.freeze({
  NPC01: {
    unmetTitle: '갈림길의 짐수레',
    title: '마고의 짐수레',
    unmetShort: '짐수레',
    short: '마고',
    insideDesc: '넓은 갈림길 옆, 바퀴 밑에 쐐기가 박힌 짐수레 차양 아래다. 지나온 구역의 재료와 물건이 가지런히 놓여 있다.',
    enterLabel: '마고의 짐수레에 들른다 (10분)',
    enterAliases: ['마고의 짐수레에 들어간다', '마고의 수레로 간다', '짐수레에 들른다'],
  },
  NPC02: {
    unmetTitle: '붉은 장갑이 걸린 천막',
    title: '울바의 대피소',
    unmetShort: '천막',
    short: '울바',
    insideDesc: '바람과 낙석을 피할 수 있는 바위 안쪽 천막 안이다. 모닥불 위에 걸린 주전자 손잡이에 붉은 벙어리장갑이 씌워져 있다.',
    enterLabel: '울바의 대피소에 들어간다 (10분)',
    enterAliases: ['울바의 천막에 들어간다', '대피소에 들어간다'],
  },
  NPC03: {
    unmetTitle: '두 수저가 걸린 식당',
    title: '식당 ‘두 수저’',
    unmetShort: '식당',
    short: '두 수저',
    insideDesc: '마지막 취사장의 거주 천막에 붙은 식당 ‘두 수저’ 안이다. 큰 솥에서 김이 오르고 솥전 안쪽에 나무숟가락 두 자루가 걸려 있다.',
    enterLabel: '식당 ‘두 수저’에 들어간다 (10분)',
    enterAliases: ['두 수저에 들어간다', '보리 영감의 식당에 들어간다'],
  },
  NPC04: {
    unmetTitle: '단추 가격표 좌판',
    title: '도톰의 잡화 좌판',
    unmetShort: '좌판',
    short: '도톰',
    insideDesc: '보급대 한쪽에 펼쳐진 작은 잡화 좌판 앞이다. 로프와 분필, 심지와 붕대마다 단추로 꿰맨 가격표가 하나씩 매달려 있다.',
    enterLabel: '도톰의 잡화 좌판에 들른다 (10분)',
    enterAliases: ['도톰의 좌판에 간다', '잡화 좌판에 들른다'],
  },
  NPC05: {
    unmetTitle: '망치 울리는 작업대',
    title: '핀의 작업대',
    unmetShort: '작업대',
    short: '핀',
    insideDesc: '폐설비 판자를 얹어 꾸민 현장 작업대 곁이다. 망치와 보강띠, 닳은 부품들이 손 닿는 자리에 가지런히 놓여 있다.',
    enterLabel: '핀의 작업대에 들른다 (10분)',
    enterAliases: ['핀의 작업대로 간다', '작업대에 들른다'],
  },
  NPC06: {
    unmetTitle: '작은 우산이 놓인 처마',
    title: '소해의 유실물 처마',
    unmetShort: '처마',
    short: '소해',
    insideDesc: '비바람을 피할 수 있는 처마 아래, 마른 천 위에 주인 잃은 물건들이 펼쳐져 있다. 감정대 한쪽에 작은 우산이 거꾸로 놓여 있다.',
    enterLabel: '소해의 유실물 처마에 들른다 (10분)',
    enterAliases: ['소해의 처마로 간다', '유실물 처마에 들른다'],
  },
  NPC07: {
    unmetTitle: '서랍 달린 휴게 벽',
    title: '모로의 우편함',
    unmetShort: '우편함',
    short: '모로',
    insideDesc: '상층 우편로의 그늘진 휴게 벽 아래다. 등껍질 서랍마다 주소 봉투가 가지런히 꽂혀 있고 문밖으로 상추 끝이 흔들린다.',
    enterLabel: '모로의 우편함에 들른다 (10분)',
    enterAliases: ['모로에게 간다', '우편함에 들른다'],
  },
  NPC08: {
    unmetTitle: '달빛 솔기 탈의막',
    title: '오디의 탈의막',
    unmetShort: '탈의막',
    short: '오디',
    insideDesc: '천을 둘러 친 작은 탈의막 안이다. 달빛이 비치는 바느질 견본과 월견사 타래가 줄지어 걸려 있다.',
    enterLabel: '오디의 탈의막에 들어간다 (10분)',
    enterAliases: ['탈의막에 들어간다', '오디에게 간다'],
  },
  NPC09: {
    unmetTitle: '물대야 곁 지도대',
    title: '도레의 지도대',
    unmetShort: '지도대',
    short: '도레',
    insideDesc: '빗받침과 물대야 곁에 반쯤 지워진 지도가 말려져 있는 작업 자리다. 먹물깃과 물에 띄울 깃털이 나란히 놓여 있다.',
    enterLabel: '도레의 지도대에 들른다 (10분)',
    enterAliases: ['도레에게 간다', '지도대에 들른다'],
  },
  NPC10: {
    unmetTitle: '각설탕 마차 곁',
    title: '티스푼 경의 초소',
    unmetShort: '마차',
    short: '티스푼 경',
    insideDesc: '긴 식탁의 샛길 어귀, 빈 각설탕 마차 곁에 작은 손수건 깃발이 서 있다. 식탁 기사단의 작은 근위병들이 대열을 살핀다.',
    enterLabel: '티스푼 경의 초소에 들른다 (10분)',
    enterAliases: ['티스푼 경에게 간다', '각설탕 마차 곁으로 간다'],
  },
});

const finalConsonant = word => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 ? code % 28 : 0;
};
const iga = word => word + (finalConsonant(word) ? '이' : '가');
const gwa = word => word + (finalConsonant(word) ? '과' : '와');
const eul = word => word + (finalConsonant(word) ? '을' : '를');
const npcRoomMeta = id => NPC_ROOMS[id] || {
  unmetTitle: '길가의 자리', title: '주민 자리', unmetShort: '자리', short: '주민',
  insideDesc: '본길에서 한 걸음 물러난 조용한 자리다.', enterLabel: '주민 자리에 들른다 (10분)', enterAliases: [],
};

function seededStop(slotId, first, last) {
  let hash = 2166136261;
  for (const char of `${slotId}/Z01/${first}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return first + (hash >>> 0) % (last - first + 1);
}

export function createNpcPlacements(slotId) {
  const stops = stopRanges.map(([first,last])=>seededStop(slotId,first,last));
  return forestFloors.map(floor=>({floor,npcId:stops.includes(floor) ? merchantId : null,met:false}));
}

export function validNpcPlacements(placements, explored) {
  if (!Array.isArray(placements) || placements.length !== forestFloors.length) return false;
  const validFloor = forestFloors.every((floor,i) => {
    const p = placements[i];
    return p && p.floor === floor && (p.npcId === null || p.npcId === merchantId)
      && typeof p.met === 'boolean' && (!p.met || p.npcId === merchantId && explored.has(floor));
  });
  return validFloor && stopRanges.every(([first,last]) =>
    placements.slice(first-1,last).filter(p=>p.npcId === merchantId).length === 1);
}

export function validStagedNpcPlacements(state, scene) {
  if (state.tower.regionalNpcStops.length !== scene.tower.regionalNpcStops.length) return false;
  return [...state.tower.npcPlacements,...state.tower.regionalNpcStops].every(p => {
    const staged = stopsForFloor(scene.tower,p.floor).find(row=>row.floor === p.floor);
    if (!staged) return false;
    if (staged.priority !== p.priority) return false;
    if (staged.npcId !== p.npcId) {
      if (!p.priority || p.npcId || state.tower.exploredFloors.includes(p.floor) || scene.place!=='tower'+p.floor ||
        !scene.log.some(line=>line.sceneAction==='move') || staged.npcId !== priorityId(state,p.floor)) return false;
    }
    if (staged.met === p.met) return true;
    return staged.met && scene.place === 'tower'+p.floor && scene.log.some(line=>
      line.role === 'system' && line.cityEvent === meetingId(p));
  });
}

const byId = new Map(towerNpcs.map(n=>[n.id,n]));
// Only completed encounters in this expedition reveal a dossier. Party names can be typed freely.
export function metTowerNpcs(state) {
  const records = new Set();
  for (const stops of [state?.tower?.npcPlacements,state?.tower?.regionalNpcStops]) {
    for (const stop of stops || []) {
      if (stop.met && byId.has(stop.npcId)) records.add(byId.get(stop.npcId));
    }
  }
  return [...records];
}
function eligible(id,floor) {return byId.get(id)?.floorRanges.some(([first,last])=>floor >= first && floor <= last);}
const stopsForFloor = (tower,n)=>n <= 10 ? tower.npcPlacements : tower.regionalNpcStops;
const meetingId = p=>'tower'+p.floor+'-meet-'+(p.npcId === merchantId ? 'mago' : p.npcId.toLowerCase());

export function createRegionalNpcStops(slotId) {
  const rows = new Map();
  function place(id,candidates) {
    const free = candidates.filter(f=>eligible(id,f) && !rows.has(f));
    if (!free.length) return;
    const f = free[seededStop(slotId+'/'+id+'/'+candidates[0],0,free.length-1)];
    rows.set(f,{floor:f,npcId:id,met:false});
  }
  place('NPC03',[99]);
  place('NPC04',byId.get('NPC04').floorRanges.map(([floor])=>floor));
  for (let first=11;first<200;first+=10) {
    const floors = Array.from({length:10},(_,i)=>first+i).filter(n=>n<200 && n!==100 && n!==99);
    for (const id of ['NPC10','NPC08','NPC09','NPC06','NPC02','NPC05','NPC01','NPC07']) place(id,floors);
    const free = floors.filter(f=>f<99 && !rows.has(f));
    if (free.length) {
      const floor=free[seededStop(slotId+'/priority/'+first,0,free.length-1)];
      rows.set(floor,{floor,npcId:null,priority:true,met:false});
    }
  }
  return [...rows.values()].sort((a,b)=>a.floor-b.floor);
}

export function validRegionalNpcStops(rows,explored) {
  if (!Array.isArray(rows) || new Set(rows.map(row=>row?.floor)).size !== rows.length) return false;
  return rows.every(p=>p && Number.isInteger(p.floor) && p.floor>=11 &&
    (p.priority ? p.floor>=11 && p.floor<=98 && (p.npcId===null || ['NPC02','NPC05'].includes(p.npcId) && eligible(p.npcId,p.floor)) : eligible(p.npcId,p.floor)) &&
    typeof p.met === 'boolean' && (!p.met || p.npcId && explored.has(p.floor))) && rows.some(p=>p.floor === 99 && p.npcId === 'NPC03');
}

function priorityId(s,floor) {
  const t=s.tower.npcTrail;
  if (eligible('NPC02',floor) && Number.isInteger(t?.hazardFloor) && t.hazardFloor===s.tower.activeFloor) return 'NPC02';
  const damaged=Object.values(s.field.equipped || {}).some(id=>id && t?.wear[id]>0);
  return damaged && eligible('NPC05',floor) ? 'NPC05' : null;
}
export function resolvePriorityNpc(s,floor) {
  if (s.tower.exploredFloors.includes(floor)) return;
  const stop=s.tower.regionalNpcStops?.find(p=>p.floor===floor && p.priority);
  if (stop) stop.npcId=priorityId(s,floor);
}

export function floorNpc(state,floor = state.tower?.activeFloor,arriving = false) {
  if (floor == null || !state.tower?.exploredFloors.includes(floor)) return null;
  const p = stopsForFloor(state.tower,floor)?.find(row=>row.floor === floor);
  if (!p?.npcId) return null;
  if (p.npcId === 'NPC03') {
    const visits = state.log.filter(line=>line.role === 'player' && line.sceneAction === 'move' && line.place === 'tower99').length + Number(arriving);
    if (visits > 0 && visits % 2 === 0) return null;
  }
  return {...byId.get(p.npcId),floor,met:p.met};
}

export function magoAtFloor(state, floor = state.tower?.activeFloor) {
  const p = floorNpc(state,floor);
  return p?.id === merchantId ? {id:merchantId,name:merchantName,floor,met:p.met} : null;
}

export function inNpcRoom(state) {
  const floor = state?.tower?.inNpcRoom;
  if (!Number.isInteger(floor) || floor !== state.tower.activeFloor || state.place !== 'tower'+floor) return null;
  const npc = floorNpc(state,floor);
  return npc?.met ? npc : null;
}

export function exitNpcRoom(state) {
  if (state?.tower && Object.hasOwn(state.tower,'inNpcRoom')) delete state.tower.inNpcRoom;
}

export function validNpcRoomPresence(tower) {
  if (tower.inNpcRoom === undefined) return true;
  if (!Number.isInteger(tower.inNpcRoom) || tower.inNpcRoom !== tower.activeFloor || tower.inRoom !== undefined) return false;
  const stop = stopsForFloor(tower,tower.inNpcRoom)?.find(row => row.floor === tower.inNpcRoom);
  return Boolean(stop?.npcId && stop.met);
}

export function npcRoomName(npc) {
  if (!npc?.id) return '';
  const meta = npcRoomMeta(npc.id);
  return npc.met ? meta.title : meta.unmetTitle;
}

function npcRoomEntryBlock(state) {
  if (combatEngaged(state)) return '교전 중에는 곁 공간에 들어갈 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  return '';
}

export function floorNpcParted(state, npc) {
  if (!state || !npc?.name) return false;
  if (state.partyMembers?.includes(npc.name) || state.scenePeople?.includes(npc.name) || state.encounter === npc.name) {
    return false;
  }
  const log = Array.isArray(state.log) ? state.log : [];
  for (let i = log.length - 1; i >= 0; i--) {
    const line = log[i];
    if (!line || line.place !== state.place) break;
    if (line.role === 'system') {
      if (line.person === npc.name) {
        if (line.partyAction === 'dismiss' || line.partyAction === 'leave') return true;
        if (line.partyAction === 'meet' || line.partyAction === 'join' || line.partyAction === 'focus') return false;
      }
      if (line.cityEvent && Array.isArray(line.people) && line.people.includes(npc.name)) return false;
      if (Array.isArray(line.departurePeople)) break;
    }
    if (line.role === 'player') {
      if (line.localDeparture && Array.isArray(line.departurePeople) && line.departurePeople.includes(npc.name)) return true;
      if (line.sceneAction === 'move' || line.sceneAction === 'start-campaign') break;
    }
  }
  return false;
}

export function metMagoHere(state) {
  const inside = inNpcRoom(state);
  return Boolean(inside?.id === merchantId && !floorNpcParted(state,inside));
}

export function permitsMagoPresence(state, name) {
  if (state.partyMembers?.includes(name) || state.scenePeople?.includes(name)) return true;
  if (cityNpc(name)) return cityNpcHere(state,name);
  if (!towerNpcs.some(n=>n.name===name)) return true;
  const inside = inNpcRoom(state);
  return Boolean(inside?.met && inside.name === name);
}

export function floorNpcScene(state,arriving = false) {
  const npc = floorNpc(state,state.tower?.activeFloor,arriving);
  if (!npc || state.place !== 'tower'+npc.floor) return null;
  const merchant = npc.id === merchantId;
  const meta = npcRoomMeta(npc.id);
  if (!arriving && inNpcRoom(state)?.id === npc.id) {
    if (floorNpcParted(state,npc)) return null;
    return {name:npc.name,gender:npc.gender,role:merchant ? npc.origin+' '+npc.role : npc.role,
      situation:merchant ? '마고가 갈림길의 짐수레에서 지나온 구역의 물건을 펼쳐 놓고 있다.' : npc.sign};
  }
  if (!npc.met) return {situation:merchant ? cartSign : npc.sign};
  return {situation:'본길 옆에 '+meta.title+'('+npc.role+')로 들어가는 자리가 있다. '+(merchant ? cartSign : npc.sign)};
}

export function magoScene(state) {
  return magoAtFloor(state) ? floorNpcScene(state) : null;
}

export function npcRoomScene(state) {
  const npc = inNpcRoom(state);
  if (!npc) return null;
  const meta = npcRoomMeta(npc.id);
  const floor = floorInfo.get(npc.floor);
  const parted = floorNpcParted(state,npc);
  const detail = parted
    ? meta.insideDesc+' 지금은 '+gwa(npc.name)+' 인사를 마친 뒤다.'
    : meta.insideDesc+' '+iga(npc.name)+' 자리를 지키고 있다.';
  const merchant = npc.id === merchantId;
  return {
    zone:(floor ? floor.zoneName+' · ' : '')+npc.floor+'층 곁 공간',
    situation:meta.title,
    beat:detail,
    boss:null,
    npcRoom:{
      npcId:npc.id,
      name:meta.title,
      role:npc.role,
      resident:parted ? null : npc.name,
      gender:npc.gender,
      detail,
    },
    ...(!parted ? {
      [merchant ? 'roadsideCart' : 'roadsideNpc']:{
        name:npc.name,
        gender:npc.gender,
        role:merchant ? npc.origin+' '+npc.role : npc.role,
        situation:merchant ? '마고가 갈림길의 짐수레에서 지나온 구역의 물건을 펼쳐 놓고 있다.' : npc.sign,
      },
    } : {}),
  };
}

export function npcRoomDoor(state) {
  if (inNpcRoom(state) || Number.isInteger(state?.tower?.inRoom)) return null;
  const npc = floorNpc(state);
  if (!npc || state.place !== 'tower'+npc.floor) return null;
  const meta = npcRoomMeta(npc.id);
  return npc.met
    ? meta.title+'('+npc.role+')로 들어가는 자리가 본길 옆에 있다.'
    : (npc.id === merchantId ? cartSign : npc.sign);
}

export function npcRoomSign(state) {
  if (Number.isInteger(state?.tower?.inRoom)) return null;
  const inside = inNpcRoom(state);
  if (inside) {
    const meta = npcRoomMeta(inside.id);
    const parted = floorNpcParted(state,inside);
    return {
      inside:true, floor:inside.floor, npcId:inside.id, met:true, parted,
      title:meta.title, kind:inside.role,
      text:parted ? meta.insideDesc+' 지금은 '+gwa(inside.name)+' 인사를 마친 뒤다.' : meta.insideDesc,
      actionId:'tower'+inside.floor+'-npc-leave',
      buttonLabel:'본길로 돌아가기 ('+NPC_ROOM_TRIP_MINUTES+'분)',
    };
  }
  const npc = floorNpc(state);
  if (!npc || state.place !== 'tower'+npc.floor) return null;
  const meta = npcRoomMeta(npc.id);
  return {
    inside:false, floor:npc.floor, npcId:npc.id, met:npc.met, parted:false,
    title:npc.met ? meta.title : meta.unmetTitle,
    kind:npc.met ? npc.role : '길가의 자리',
    text:npc.met ? meta.insideDesc : (npc.id === merchantId ? cartSign : npc.sign),
    actionId:npc.met ? 'tower'+npc.floor+'-npc-enter' : meetingId({floor:npc.floor,npcId:npc.id}),
    buttonLabel:npc.met ? '들어가기 ('+NPC_ROOM_TRIP_MINUTES+'분)' : '찾아가기',
  };
}

export function mapNpcRooms(state) {
  const rooms = new Map();
  if (!state?.tower) return rooms;
  const visited = new Set(state.visited || []);
  for (const stops of [state.tower.npcPlacements,state.tower.regionalNpcStops]) {
    for (const stop of stops || []) {
      if (!stop?.npcId || !visited.has('tower'+stop.floor)) continue;
      const npc = byId.get(stop.npcId);
      if (!npc) continue;
      const meta = npcRoomMeta(stop.npcId);
      rooms.set(stop.floor, stop.met
        ? {known:true, npcId:stop.npcId, label:meta.short, title:meta.title+' ('+npc.role+')'}
        : {known:false, npcId:null, label:meta.unmetShort, title:meta.unmetTitle+' (아직 들르지 않음)'});
    }
  }
  return rooms;
}

export function npcRoomTripTarget(state, floor) {
  if (!Number.isInteger(floor) || !state?.tower) return null;
  const stop = stopsForFloor(state.tower,floor)?.find(row => row.floor === floor);
  if (!stop?.npcId || !stop.met) return null;
  const npc = byId.get(stop.npcId);
  if (!npc) return null;
  const meta = npcRoomMeta(stop.npcId);
  return {floor, npcId:npc.id, name:npc.name, role:npc.role, title:meta.title, short:meta.short};
}

export function enterNpcRoomOnArrival(state, floor) {
  const target = npcRoomTripTarget(state,floor);
  if (!target || state.place !== 'tower'+floor || state.tower.activeFloor !== floor) return null;
  const live = floorNpc(state,floor,true);
  if (!live) {
    return {entered:false, text:target.title+'는 오늘 솥을 걸지 않아 문이 닫혀 있다.'};
  }
  const blocked = npcRoomEntryBlock(state);
  if (blocked) return {entered:false, text:target.title+'에 바로 들어가지 못했다. '+blocked};
  if (Object.hasOwn(state.tower,'inRoom')) delete state.tower.inRoom;
  state.tower.inNpcRoom = floor;
  return {
    entered:true,
    npcName:live.name,
    text:floor+'층 곁 공간 · '+target.title+' ('+target.role+')에 곧장 들어갔다. 곁 공간 +'+NPC_ROOM_TRIP_MINUTES+'분',
    npcRoom:{floor, npcId:live.id, action:'trip', trip:true},
  };
}

export function magoEncounter(state) {
  const merchant = magoAtFloor(state);
  if (!merchant || merchant.met || state.place !== 'tower'+merchant.floor) return null;
  const firstMeeting = ![...state.tower.npcPlacements,...state.tower.regionalNpcStops].some(p=>p.npcId === merchantId && p.met);
  const blocked = npcRoomEntryBlock(state);
  return {
    id:state.place+'-meet-mago', npcId:merchantId, label:'갈림길에 멈춘 짐수레를 찾아간다', invitation:cartSign,
    aliases:['갈림길의 짐수레에 다가간다','생선 풍경이 달린 수레를 찾아간다','마고의 수레를 찾아간다','마고를 만난다'],
    people:[merchantName], prose:cartSign+' '+(firstMeeting
      ? '짐칸에서 삼색 털의 상인이 앞발로 포장을 펼친다. 로프 사이에 말린 꼬리가 눈에 띄자 상인이 먼저 꼬리를 제 쪽으로 끌어당긴다. 수레의 나무 패에는 ‘마고’라고 쓰였다.'
      : '풍경 소리에 마고가 짐칸에서 고개를 내민다. 등반자의 얼굴을 알아보고 천을 접어 물건을 볼 자리를 낸다.'),
    dialogue:[{speaker:merchantName,text:firstMeeting ? '구경은 공짜야. 거기 복슬복슬한 건 내려놔. 내 꼬리야.' : (towerNpcReunionMailGreeting(state, merchantName) || '또 만났네. 여기선 이걸 펼쳐 놨어. 천천히 봐.')}],
    receipt:`${merchant.floor}층 갈림길 · 방랑 상인 마고의 수레를 찾았다. 이 층에서 물건을 사거나 교환할 수 있다.`,
    npcRoom:{floor:merchant.floor, npcId:merchantId, action:'enter', first:true},
    ...(blocked ? {blocked} : {}),
  };
}

export function recordMagoMeeting(state) {
  const placement = stopsForFloor(state.tower,state.tower.activeFloor).find(p=>p.floor === state.tower.activeFloor);
  if (placement?.npcId !== merchantId || placement.met || state.place !== 'tower'+placement.floor) {
    throw Error('지금 찾아갈 수 있는 상인의 수레가 없어.');
  }
  placement.met = true;
  if (Object.hasOwn(state.tower,'inRoom')) delete state.tower.inRoom;
  state.tower.inNpcRoom = placement.floor;
}

function npcEnterAction(state, npc) {
  const meta = npcRoomMeta(npc.id);
  const blocked = npcRoomEntryBlock(state);
  return {
    id:'tower'+npc.floor+'-npc-enter',
    people:[npc.name],
    label:meta.enterLabel,
    aliases:[...meta.enterAliases, meta.title+'에 들어간다', meta.title+'에 들른다', npc.name+'에게 간다', eul(npc.name)+' 찾아간다'],
    invitation:npc.id === merchantId ? cartSign : npc.sign,
    prose:meta.insideDesc+' '+iga(npc.name)+' 반갑게 고개를 든다.',
    receipt:npc.floor+'층 곁 공간 · '+meta.title+'에 들어갔다.',
    fieldUtility:true,
    scheduleWaitMinutes:NPC_ROOM_TRIP_MINUTES,
    npcRoom:{floor:npc.floor, npcId:npc.id, action:'enter'},
    ...(blocked ? {blocked} : {}),
    applyField(s) {
      if (Object.hasOwn(s.tower,'inRoom')) delete s.tower.inRoom;
      s.tower.inNpcRoom = npc.floor;
    },
  };
}

function npcLeaveAction(state, npc) {
  const meta = npcRoomMeta(npc.id);
  return {
    id:'tower'+npc.floor+'-npc-leave',
    people:[],
    label:'본길로 돌아간다 ('+NPC_ROOM_TRIP_MINUTES+'분)',
    aliases:['본길로 나간다','자리에서 나온다', meta.title+'에서 나온다', eul(meta.title)+' 떠난다'],
    invitation:'바깥으로 '+npc.floor+'층 본길의 기척이 이어진다.',
    prose:eul(meta.title)+' 뒤로하고 '+npc.floor+'층 본길로 돌아온다.',
    receipt:meta.title+'에서 나와 '+npc.floor+'층 본길로 돌아왔다.',
    fieldUtility:true,
    scheduleWaitMinutes:NPC_ROOM_TRIP_MINUTES,
    npcRoom:{floor:npc.floor, npcId:npc.id, action:'leave'},
    applyField(s) {
      exitNpcRoom(s);
      if (!s.partyMembers?.includes(npc.name)) {
        s.scenePeople = (s.scenePeople || []).filter(name => name !== npc.name);
        s.collaborators = (s.collaborators || []).filter(name => name !== npc.name);
        if (s.encounter === npc.name) s.encounter = null;
      }
    },
  };
}

const signs = {NPC02:'붉은 벙어리장갑이 걸린 천막에 들어간다',NPC03:'두 수저가 걸린 식당 문을 연다',NPC04:'단추 가격표가 걸린 좌판을 찾는다',
  NPC05:'두 번씩 망치가 울리는 작업대를 찾는다',NPC06:'작은 우산이 놓인 처마로 간다',NPC07:'서랍 달린 등껍질 곁으로 간다',
  NPC08:'달빛 솔기가 보이는 탈의막을 찾는다',NPC09:'물대야 곁에서 마르는 지도를 살핀다',NPC10:'각설탕 마차 곁의 작은 깃발을 찾는다'};

export function towerNpcEncounters(state) {
  const inside = inNpcRoom(state);
  if (inside) {
    const services = inside.id === merchantId || floorNpcParted(state,inside) ? [] : npcServices(state,inside);
    return [...services, npcLeaveAction(state,inside)];
  }
  const npc = floorNpc(state);
  const other = [foundButton(state)].filter(Boolean);
  if (!npc || state.place !== 'tower'+npc.floor) return other;
  if (npc.met) return [npcEnterAction(state,npc), ...other];
  if (npc.id === merchantId) return [magoEncounter(state), ...other].filter(Boolean);
  const known = state.tower.regionalNpcStops.some(p=>p.npcId === npc.id && p.met);
  const text = known ? iga(npc.name)+' 먼저 얼굴을 알아보고 자리를 내준다.' : npc.origin+' '+npc.role+' '+iga(npc.name)+' 고개를 든다.';
  const blocked = npcRoomEntryBlock(state);
  return [{id:meetingId({floor:npc.floor,npcId:npc.id}),npcId:npc.id,label:signs[npc.id],invitation:npc.sign,people:[npc.name],
    prose:npc.sign+' '+text,dialogue:[{speaker:npc.name,text:(known && towerNpcReunionMailGreeting(state, npc.name)) || npc.dialogue}],receipt:npc.floor+'층 · '+npc.name+(known ? '에게 다시 인사했다.' : '의 이름과 일을 알게 됐다.'),
    npcRoom:{floor:npc.floor, npcId:npc.id, action:'enter', first:true},
    ...(blocked ? {blocked} : {})},...other];
}

export function recordTowerNpcAction(state,encounter) {
  if (!encounter.npcId) return;
  if (encounter.npcService) return applyNpcService(state,encounter);
  if (encounter.npcId === merchantId) return recordMagoMeeting(state);
  const p = stopsForFloor(state.tower,state.tower.activeFloor)?.find(row=>row.floor === state.tower.activeFloor);
  if (!p || p.met || p.npcId !== encounter.npcId || encounter.id !== meetingId(p)) throw Error('지금 만날 수 없는 주민이야.');
  p.met = true;
  if (Object.hasOwn(state.tower,'inRoom')) delete state.tower.inRoom;
  state.tower.inNpcRoom = p.floor;
}
