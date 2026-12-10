import {canReceivePorchVisitHere, waitingPorchGuests} from '../game/gate-notes.js';
import {backyardMinutes} from '../game/world-clock.js';
import {yardOpen} from '../game/yard.js';

function porchVisits(state) {
  const gate = state.tower?.yard?.gate;
  const visits = new Map();
  for (const guest of gate?.guests || []) {
    visits.set(JSON.stringify(['tea', guest.person, guest.arrivedSlot]), {kind: 'tea', person: guest.person});
  }
  for (const [person, visit] of Object.entries(gate?.steps || {})) {
    if (visit?.step !== 3) continue;
    visits.set(JSON.stringify(['visit', person, visit.at, visit.visitUntil]), {kind: 'visit', person});
  }
  return visits;
}

// 화면 갱신 사이에 확정된 새 방문만 알린다. 저장 데이터에는 알림 상태를 쓰지 않는다.
export function createPorchArrivalTracker() {
  let previous = null;
  return state => {
    if (!state?.id) {
      previous = null;
      return false;
    }
    // 진행 중인 턴은 취소될 수 있으므로 마지막 확정 상태를 유지한다.
    if (state.pendingReply && previous?.slot === state.id) return false;
    const current = {
      slot: state.id,
      turn: state.turn,
      minutes: backyardMinutes(state.clock),
      visits: porchVisits(state),
    };
    const before = previous;
    previous = current;
    // 처음 연 저장, 다른 저장으로 전환, 되돌린 장면에 있던 손님은 조용히 기억한다.
    if (!before || before.slot !== current.slot || current.turn < before.turn
        || current.minutes < before.minutes || state.pendingReply) return false;
    // 외출 중 생긴 방문도 기억하되, 귀가할 때 뒤늦게 노크하지 않는다.
    if (!yardOpen(state) || !canReceivePorchVisitHere(state)) return false;
    const fresh = [...current.visits].filter(([key]) => !before.visits.has(key)).map(([, visit]) => visit);
    if (fresh.some(visit => visit.kind === 'tea')) return true;
    if (!fresh.length) return false;
    const waiting = new Set(waitingPorchGuests(state).map(guest => guest.person));
    return fresh.some(visit => waiting.has(visit.person));
  };
}
