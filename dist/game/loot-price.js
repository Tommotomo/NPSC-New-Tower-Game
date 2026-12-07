// 던전 전리품의 기준가(12월 7일 상향). 상점 판매가는 이 값의 절반이다.
// 구역 보스 보상 60 + 구역×60, 층 완료 보상 10 + 층×1.5(같은 구역 안에서도 층을 따라 오른다), 지역 재료와 그 가공품 8 + 구역×10.
// 구역 전리품이 아니면 null을 돌려준다.
export function lootBasePrice(item) {
  if (typeof item?.zoneId !== 'string' || !/^Z\d{2}$/u.test(item.zoneId)) return null;
  const zoneOrd = Number(item.zoneId.slice(1));
  if (zoneOrd <= 0) return null;
  if (item.kind === '구역 보스 보상') return 60 + zoneOrd * 60;
  if (item.kind === '층 완료 보상' && Number.isInteger(item.floor) && item.floor > 0) return 10 + Math.floor(item.floor * 1.5);
  return 8 + zoneOrd * 10;
}

// 상점에 한 개를 팔 때의 기본 값(친밀도·거처 덤을 붙이기 전).
export const lootSellPrice = item => {
  const base = lootBasePrice(item);
  return base === null ? null : Math.max(1, Math.floor(base / 2));
};
