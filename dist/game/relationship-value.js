// 수첩에 표시하는 신뢰와 우편 판정에 같은 값을 사용한다.
// 신뢰 0은 유효한 값이다. 아직 신뢰 기록이 없는 구버전만 기존 호감도를 사용한다.
export function relationshipValue(record, fallback = 0) {
  if (Number.isInteger(record?.trust)) return record.trust;
  return Number.isFinite(record?.score) ? record.score : fallback;
}

// 수첩의 확정 관계와 연인 인장, 동행 중 서신 교환에 같은 관계 구분을 쓴다.
export const ROMANTIC_RELATIONS = Object.freeze(['연인', '약혼자', '부부']);

export function isRomanticStage(stage) {
  return ROMANTIC_RELATIONS.includes(stage);
}
