// 게임 내 일주일(7일) × 4시간대(아침·낮·저녁·밤) 통합 일정표 모델 (C안 확정).
// 소식 절정/예고 · 편지 약속/잡우편 · 발견한 정기 일정 · 진행 중인 동료 독립 활동을 한 격자에 모은다.
import {placeById} from './data.js';
import {worldTime} from './world-clock.js';
import {discoveredSchedules, scheduleDay} from './event-schedules.js';
import {mailAppointmentSchedules} from './mail.js';
import {worldEventsView} from './world-events.js';
import {localNpcPortrait, NPC_PORTRAITS} from './portraits.js';
import {placeThumbFor, waxSealForTemper} from './world-event-rp.js';
import {plannerWeekRows} from './planner.js';

const DAY_MS = 86_400_000;
const DAY_MINUTES = 1440;
const WEEKDAYS = Object.freeze(['일', '월', '화', '수', '목', '금', '토']);

export const SCHEDULE_PERIODS = Object.freeze([
  Object.freeze({id: 'morning', label: '아침', hours: '05–09', match: h => h >= 5 && h < 9}),
  Object.freeze({id: 'day', label: '낮', hours: '09–17', match: h => h >= 9 && h < 17}),
  Object.freeze({id: 'evening', label: '저녁', hours: '17–21', match: h => h >= 17 && h < 21}),
  Object.freeze({id: 'night', label: '밤', hours: '21–05', match: h => h >= 21 || h < 5}),
]);

export function periodIdForHour(hour) {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 9) return 'morning';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'evening';
  return 'night';
}

function fmtClock(minutes) {
  const m = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

function shortTitle(text, max = 9) {
  const clean = String(text || '').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1) + '…';
}

function portraitFor(name) {
  const src = NPC_PORTRAITS[name];
  return src ? (localNpcPortrait(src, {size: 's'}) || src) : '';
}

// span: 며칠 치를 모을지(오늘 포함). 주간 격자와 띠 · 쪽지는 7, 월간 보기는 31(내 일정을 적을 수 있는 30일 뒤까지)을 쓴다.
export const SCHEDULE_MONTH_SPAN = 31;
export function weeklyScheduleModel(state, view = null, {span: wantedSpan = 7} = {}) {
  const span = Math.max(7, Math.min(62, Math.trunc(wantedSpan) || 7));
  if (!state?.clock) {
    return {span, allDays: [], todayDow: 0, days: [], periods: SCHEDULE_PERIODS, nowPeriod: 'day', nowTime: '08:00', nowMinutes: 480, items: [], cells: new Map(), clashes: 0, upcomingSummary: []};
  }
  const t = worldTime(state);
  const nowMinutes = t.hour * 60 + t.minute;
  const nowPeriod = periodIdForHour(t.hour);
  const baseUtc = Date.UTC(t.year, t.month - 1, t.dayOfMonth);
  const allDays = Array.from({length: span}, (_, idx) => {
    const d = new Date(baseUtc + idx * DAY_MS);
    const month = d.getUTCMonth() + 1;
    const dom = d.getUTCDate();
    return {
      idx,
      day: t.day + idx,
      date: month + '/' + dom,
      dateLabel: month + '월 ' + dom + '일',
      dateKey: d.toISOString().slice(0, 10),
      month,
      dayOfMonth: dom,
      weekday: WEEKDAYS[d.getUTCDay()],
      today: idx === 0,
    };
  });
  const days = allDays.slice(0, 7);
  const todayDow = new Date(baseUtc).getUTCDay();

  const evView = view || (state.field ? worldEventsView(state) : null);
  const items = [];

  // 1. World Events (accepted climaxes + open/foreseen climaxes within 7 days)
  if (evView) {
    const pushEventCard = (card, kind, kindLabel) => {
      if (!card.climax?.clocked || card.climax.missed || !Number.isFinite(card.climax.startIn)) return;
      const startTotal = nowMinutes + card.climax.startIn;
      const dayIdx = Math.floor(startTotal / DAY_MINUTES);
      if (dayIdx < 0 || dayIdx >= span) return;
      const startMin = ((startTotal % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
      const endMin = startMin + (card.climax.length || 180);
      items.push({
        id: kind + ':' + card.id,
        kind,
        kindLabel,
        title: card.title,
        short: shortTitle(card.title, 8),
        dayIdx,
        periodId: periodIdForHour(startMin / 60),
        startMin,
        endMin,
        startClock: fmtClock(startMin),
        hoursText: fmtClock(startMin) + '–' + fmtClock(endMin),
        place: card.place,
        placeName: card.placeName + (card.climax.where ? ' · ' + card.climax.where : ''),
        here: card.here,
        travelText: card.here ? '지금 여기' : '다른 마을',
        note: kind === 'climax'
          ? (card.role ? '참여 중 · ' + card.role.label + ' · 근거 ' + card.evidenceCount + '개' : '참여 중인 소식 절정')
          : '미수락 새 소식 · 절정 전 수락 가능',
        openNow: Boolean(card.climax.open),
        recurring: false,
        eventId: card.id,
        thumb: placeThumbFor(card.place),
        wax: waxSealForTemper(card.temper?.id, Boolean(card.climax.open)),
        avatar: '',
        sortOrder: dayIdx * DAY_MINUTES + startMin,
        ref: card,
      });
    };
    for (const card of evView.accepted || []) pushEventCard(card, 'climax', '참여 절정');
    for (const card of evView.foreseen || []) pushEventCard(card, 'open', '먼저 안 소식');
    for (const card of evView.open || []) pushEventCard(card, 'open', '새 소식 절정');
  }

  // 2. Mail appointments & random mail events within 7 days
  for (const row of mailAppointmentSchedules(state)) {
    if (!Number.isFinite(row.dayOffset) || row.dayOffset < 0 || row.dayOffset >= span) continue;
    const startMin = (row.startHour ?? 9) * 60;
    const endMin = (row.endHour ?? 17) * 60;
    const isRandom = row.kind === 'random';
    items.push({
      id: 'mail:' + row.id,
      kind: 'mail',
      kindLabel: isRandom ? '잡우편 행사' : '편지 약속',
      title: isRandom ? row.with : row.with + ' · 만남 약속',
      short: shortTitle(row.with, 8),
      dayIdx: row.dayOffset,
      periodId: periodIdForHour(row.startHour ?? 9),
      startMin,
      endMin,
      startClock: fmtClock(startMin),
      hoursText: fmtClock(startMin) + '–' + fmtClock(endMin),
      place: row.place,
      placeName: row.placeName,
      here: row.place === state.place,
      travelText: row.place === state.place ? '지금 여기' : '이동 필요',
      note: isRandom ? '잡우편에서 알게 된 날 · 가 보면 장면에서 이야기 가능' : '확정된 편지 약속 · 그 시간대에 방문하면 반드시 만남',
      openNow: Boolean(row.open),
      recurring: false,
      eventId: null,
      thumb: placeThumbFor(row.place),
      wax: './assets/mail/wax-mail.webp',
      avatar: isRandom ? '' : portraitFor(row.with),
      sortOrder: row.dayOffset * DAY_MINUTES + startMin,
      ref: row,
    });
  }

  // 3. Discovered recurring schedules expanded over 7 days
  if (state.field) {
    const source = state.pendingReply ? {...state, pendingReply: undefined} : state;
    const todaySchedDay = scheduleDay(source, 0);
    for (const row of discoveredSchedules(source)) {
      // 탑 던전 층별 1회성 기믹(81~90층 해시계 등)은 주간 마을 일정표에 매일 펼치지 않는다.
      if (row.complete || row.floor) continue;
      for (let dayIdx = 0; dayIdx < span; dayIdx++) {
        // Check day eligibility for 3-day boat
        const sDay = todaySchedDay + dayIdx;
        if (row.id === 'sailport-dispatch-boat' && !(sDay >= 3 && sDay % 3 === 0)) continue;
        // Skip today if already passed and not open
        if (dayIdx === 0 && nowMinutes >= row.end) continue;
        const isDaily = row.id === 'bellgate-night-hearth';
        items.push({
          id: 'sched:' + row.id + ':d' + dayIdx,
          kind: 'schedule',
          kindLabel: '정기 일정',
          title: row.name,
          short: shortTitle(row.name.replace(/^야간 |^사흘 /, ''), 8),
          dayIdx,
          periodId: periodIdForHour(row.start / 60),
          startMin: row.start,
          endMin: row.end,
          startClock: fmtClock(row.start),
          hoursText: fmtClock(row.start) + '–' + fmtClock(row.end),
          place: row.place,
          placeName: row.placeName,
          here: row.place === state.place,
          travelText: row.travelMinutes === 0 ? '지금 여기' : row.travelMinutes === null ? '가 본 길 없음' : '이동 ' + row.travelMinutes + '분',
          note: row.hours + (dayIdx === 0 && row.received ? ' · 이번 회차 수령 완료' : ''),
          openNow: dayIdx === 0 && Boolean(row.open && !row.received),
          recurring: isDaily && dayIdx > 0,
          eventId: null,
          thumb: placeThumbFor(row.place),
          wax: '',
          avatar: '',
          sortOrder: dayIdx * DAY_MINUTES + row.start,
          ref: row,
        });
      }
    }
  }

  // 내 일정: 플레이어가 직접 적은 것(game/planner.js). 오늘 지난 것도 「지남」으로 남겨 둔다.
  for (const row of plannerWeekRows(state, undefined, span)) {
    const place = row.place && placeById[row.place] ? row.place : '';
    const here = Boolean(place) && place === state.place;
    items.push({
      id: 'mine:' + row.id,
      kind: 'mine',
      kindLabel: '내 일정',
      title: row.title,
      short: shortTitle(row.title, 8),
      dayIdx: row.dayOffset,
      periodId: periodIdForHour(row.start / 60),
      startMin: row.start,
      endMin: row.end,
      startClock: fmtClock(row.start),
      hoursText: fmtClock(row.start) + '–' + (row.end >= DAY_MINUTES ? '24:00' : fmtClock(row.end)),
      place,
      placeName: place ? placeById[place].name : '장소를 정하지 않음',
      here,
      travelText: row.past ? '지남' : !place ? '적어 둔 일정' : here ? '지금 여기' : '이동 필요',
      note: row.note || '직접 적어 둔 일정 · 인물이 꼭 오게 하려면 편지로 약속을 청한다',
      openNow: row.openNow,
      past: row.past,
      recurring: false,
      eventId: null,
      plannerId: row.id,
      thumb: placeThumbFor(place || state.place),
      wax: '',
      avatar: '',
      sortOrder: row.dayOffset * DAY_MINUTES + row.start,
      ref: row,
    });
  }

  // 4. Active NPC independent activities completing within 7 days
  const scheduledNpc = state.career?.npcActivities?.scheduled || [];
  const elapsed = state.clock.elapsedMinutes ?? 0;
  for (const goal of scheduledNpc) {
    if (!Number.isSafeInteger(goal?.completeAt)) continue;
    const remain = goal.completeAt - elapsed;
    if (remain < -60) continue;
    const total = nowMinutes + Math.max(0, remain);
    const dayIdx = Math.floor(total / DAY_MINUTES);
    if (dayIdx < 0 || dayIdx >= span) continue;
    const startMin = ((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
    const endMin = Math.min(DAY_MINUTES, startMin + 60);
    const leadName = goal.names?.[0] || '동료';
    const placeId = goal.place || state.place;
    items.push({
      id: 'npc:' + goal.id,
      kind: 'npc',
      kindLabel: '동료 활동',
      title: (goal.names?.join('·') || '동료') + ' · 독립 활동 완료',
      short: shortTitle(leadName + ' 활동', 8),
      dayIdx,
      periodId: periodIdForHour(startMin / 60),
      startMin,
      endMin,
      startClock: fmtClock(startMin),
      hoursText: fmtClock(startMin) + ' 완료 예정',
      place: placeId,
      placeName: placeById[placeId]?.name || placeId,
      here: placeId === state.place,
      travelText: placeId === state.place ? '지금 여기' : '다른 장소',
      note: goal.title || '독립 활동 6시간 경과 시 숙련 성장',
      openNow: remain <= 0,
      recurring: false,
      eventId: null,
      thumb: placeThumbFor(placeId),
      wax: '',
      avatar: portraitFor(leadName),
      sortOrder: dayIdx * DAY_MINUTES + startMin,
      ref: goal,
    });
  }

  items.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  const cells = new Map();
  for (const item of items) {
    const key = item.dayIdx + ':' + item.periodId;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(item);
  }
  let clashes = 0;
  // 겹침은 주간 격자(이레) 안에서만 센다.
  for (const [key, list] of cells) if (list.length >= 2 && Number(key.slice(0, key.indexOf(':'))) < 7) clashes++;

  // Compact top summary for the News tab (up to 3 nearest non-recurring-future items)
  const upcomingSummary = items
    .filter(item => !item.recurring && !item.past && item.dayIdx < 7)
    .sort((a, b) => Number(b.openNow) - Number(a.openNow) || a.sortOrder - b.sortOrder)
    .slice(0, 3);

  return {
    span,
    allDays,
    todayDow,
    days,
    periods: SCHEDULE_PERIODS,
    nowPeriod,
    nowTime: t.time,
    nowMinutes,
    items,
    cells,
    clashes,
    upcomingSummary,
  };
}
