// /신뢰와 같은 기록을 추가하되 우편 테스트의 시각과 턴을 진행하지 않는다.
export function seedTrust(state, person, value) {
  state.log.push({
    id: crypto.randomUUID(), role: 'system', source: 'local', audience: 'player',
    place: state.place, turn: state.turn, text: `${person} · 신뢰 ${value}`,
    trustChange: {person, value},
  });
}
