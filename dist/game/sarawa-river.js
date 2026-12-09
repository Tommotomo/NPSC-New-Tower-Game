import {worldTime} from './world-clock.js';

// 사라와의 타마랑(뗏목 시장)은 계절 수위에 따라 하류(건기)와 상류(우기)를 오간다.
export const RAFT_PLACE = 'tamarang';

export function isSarawaMonsoon(state) {
  if (!state?.clock) return false;
  const {month} = worldTime(state);
  return month >= 6 && month <= 9;
}

export function raftSeasonInfo(state) {
  return isSarawaMonsoon(state)
    ? {monsoon: true, label: '우기 상류 정박', connected: ['rumanga', 'prasat-mula'], away: 'bandar-kaya', awayName: '반다르 카야', nearName: '프라사트 물라 쪽 상류 만'}
    : {monsoon: false, label: '건기 하류 정박', connected: ['bandar-kaya', 'rumanga'], away: 'prasat-mula', awayName: '프라사트 물라', nearName: '반다르 카야 쪽 하류 포구'};
}

export function raftExits(state, placeId, exits) {
  const info = raftSeasonInfo(state);
  if (placeId === RAFT_PLACE) return exits.filter(id => id !== info.away);
  if (placeId === info.away && exits.includes(RAFT_PLACE)) return exits.filter(id => id !== RAFT_PLACE);
  return exits;
}

export function raftAwayMessage(state, from, to) {
  const info = raftSeasonInfo(state);
  if (to === RAFT_PLACE && from === info.away) {
    return `타마랑 뗏목 시장은 지금 ${info.label} 철이라 ${info.nearName}로 옮겨 갔어. 루망가를 거쳐 가면 만날 수 있어.`;
  }
  if (from === RAFT_PLACE && to === info.away) {
    return `타마랑 뗏목 시장은 지금 ${info.nearName}에 묶여 있어. ${info.awayName}로 가려면 루망가를 거쳐 가야 해.`;
  }
  return null;
}
