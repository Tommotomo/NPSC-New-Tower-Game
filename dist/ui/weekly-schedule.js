// 통합 팝업 ① 「일정표」 탭 · 게임 내 일주일(7일) × 4시간대(아침·낮·저녁·밤) 매트릭스 (C안 확정).
// 시간표 칸에는 캐릭터 얼굴 썸네일을 넣지 않고, 아래 일정 상세 카드의 마을 이미지는 정사각형(1:1)으로 고정한다.
import {dsIcon, escapeHTML as h, icon} from './shared.js';
import {SCHEDULE_MONTH_SPAN, weeklyScheduleModel} from '../game/weekly-schedule.js';
import {shiftDateKey} from '../game/planner.js';
import {discoveredSchedules, scheduleActions} from '../game/event-schedules.js';
import {mailAppointmentSchedules} from '../game/mail.js';
import {scheduleOpenCount, schedulePopupContents} from './event-schedules.js';
import {npcGrowthPopupSection} from './scene-activities.js';

const FILTERS = [
  ['all', '전체'],
  ['mine', '내 일정'],
  ['news', '소식'],
  ['mail', '편지 약속'],
  ['schedule', '정기 일정'],
  ['npc', '동료 활동'],
];

function detailCardHTML(state, item, days, action, hidden) {
  const busy = Boolean(state.pendingReply);
  const day = days[item.dayIdx];
  const dayText = item.dayIdx === 0 ? '오늘' : item.dayIdx === 1 ? '내일' : day ? day.date + '(' + day.weekday + ')' : '';
  const actions = [];

  if (item.kind === 'climax' || item.kind === 'open') {
    actions.push('<button type="button" class="ds-btn ds-btn--primary ds-btn--sm wsched-btn is-primary" data-jump-tab="news" data-today-goto="' + h(item.eventId) + '">' + icon('bell') + '소식 탭에서 보기</button>');
    if (!item.here && item.place) {
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="map-focus-here" data-id="' + h(item.place) + '">' + icon('pin') + '지도에서 길 보기</button>');
    } else if (item.here) {
      const mode = item.kind === 'climax' && item.openNow ? 'climax' : 'enter';
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="news-rp" data-id="' + h(item.eventId) + '" data-mode="' + mode + '" data-turn="' + h(state.turn) + '"' + (busy ? ' disabled' : '') + '>' + icon('chat') + (mode === 'climax' ? '절정 현장으로 (RP)' : '현장에 끼어들기 (RP)') + '</button>');
    }
  } else if (item.kind === 'schedule') {
    const ref = item.ref;
    if (item.here && item.dayIdx === 0) {
      const choices = busy ? [] : scheduleActions(state).filter(option => option.scheduleEvent?.id === ref.id && option.scheduleEvent.branch !== 'wait');
      if (choices.length) {
        for (const option of choices) {
          actions.push('<button type="button" class="ds-btn ds-btn--primary ds-btn--sm wsched-btn is-primary" data-act="' + h(action) + '" data-id="' + h(option.id) + '" data-turn="' + h(state.turn) + '">' + h(option.aliases?.[0] || option.label) + '</button>');
        }
      } else if (ref.canWait && !ref.received) {
        actions.push('<button type="button" class="ds-btn ds-btn--primary ds-btn--sm wsched-btn is-primary" data-act="' + h(action) + '" data-id="' + h(ref.waitId) + '" data-turn="' + h(state.turn) + '"' + (busy ? ' disabled' : '') + '>시작까지 기다리기 · ' + h(ref.nextMinutes) + '분</button>');
      }
    } else if (!item.here && item.place) {
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="map-focus-here" data-id="' + h(item.place) + '">' + icon('pin') + '지도에서 길 보기</button>');
    }
  } else if (item.kind === 'mail') {
    if (!item.here && item.place) {
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="map-focus-here" data-id="' + h(item.place) + '">' + icon('pin') + '지도에서 길 보기</button>');
    }
  } else if (item.kind === 'mine') {
    // 내 일정은 게임 명령이 아니다. 지우기는 일정표를 닫지 않고(data-planner) 쪽지 모듈이 받는다.
    if (!item.here && item.place) {
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="map-focus-here" data-id="' + h(item.place) + '">' + icon('pin') + '지도에서 길 보기</button>');
    }
    actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-planner="event-del" data-id="' + h(item.plannerId) + '">' + icon('trash') + '지우기</button>');
  } else if (item.kind === 'npc') {
    if (!item.here && item.place) {
      actions.push('<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm wsched-btn" data-act="map-focus-here" data-id="' + h(item.place) + '">' + icon('pin') + '지도에서 길 보기</button>');
    }
  }

  const parchmentAttr = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3' ? ' data-surface="parchment"' : '';
  return '<article class="wsched-detail is-' + h(item.kind) + '"' + parchmentAttr + ' data-sched-detail="' + h(item.id) + '"' + (hidden ? ' hidden' : '') + '>' +
    '<div class="wsched-detail-media">' +
      '<img src="' + h(item.thumb) + '" alt="' + h(item.placeName) + '" loading="lazy">' +
      (item.wax ? '<img class="wsched-detail-wax" src="' + h(item.wax) + '" alt="" aria-hidden="true">' : '') +
      (item.avatar ? '<img class="wsched-detail-avatar" src="' + h(item.avatar) + '" alt="" aria-hidden="true">' : '') +
    '</div>' +
    '<div class="wsched-detail-body">' +
      '<div class="wsched-detail-top">' +
        '<div class="wsched-detail-head">' +
          '<span class="wsched-detail-kicker">' + h(item.kindLabel) + ' · ' + h(dayText) + ' ' + h(item.hoursText) + '</span>' +
          '<h4>' + h(item.title) + '</h4>' +
        '</div>' +
        '<span class="wsched-detail-travel">' + h(item.openNow ? '지금 열림' : item.travelText) + '</span>' +
      '</div>' +
      '<div class="wsched-detail-meta">' +
        '<span>' + icon('pin') + h(item.placeName) + '</span>' +
        '<span>' + h(item.note) + '</span>' +
      '</div>' +
      (actions.length ? '<div class="ds-btn-group wsched-detail-acts" data-layout="hug">' + actions.join('') + '</div>' : '') +
    '</div></article>';
}

// 정기 일정(화덕 교대 · 소식배처럼 되풀이되는 것)은 오늘 것까지 모두 「반복되는 정기 일정」 체크를 따른다.
// 꺼 두면 격자에서 하나도 보이지 않는다(아래 접힌 목록과 「정기 일정」 거르기로는 언제든 볼 수 있다).
function chipHTML(item, firstId, extraClass = '') {
  const recurring = item.recurring || item.kind === 'schedule';
  const filterKind = item.kind === 'climax' || item.kind === 'open' ? 'news' : item.kind;
  const selected = item.id === firstId;
  return '<button type="button" class="wsched-chip ev-' + h(item.kind) + extraClass + (selected ? ' is-selected' : '') + (recurring ? ' is-recurring' : '') + (item.past ? ' is-past' : '') + '"' +
    ' data-sched-pick="' + h(item.id) + '" data-sched-kind="' + h(filterKind) + '"' + (recurring ? ' data-recurring="true"' : '') +
    ' aria-pressed="' + (selected ? 'true' : 'false') + '" title="' + h(item.title + ' (' + item.hoursText + ')') + '">' +
    '<span class="wsched-chip-time">' + h(item.startClock) + '</span>' +
    '<span class="wsched-chip-name">' + h(item.short) + '</span>' +
  '</button>';
}

const WEEK_HEAD = ['일', '월', '화', '수', '목', '금', '토'];

// 월간 보기: 이번 주 일요일부터 30일 뒤가 든 주까지(5~6주). 오늘 앞날과 30일 너머는 흐리게 비운다.
// 날짜 숫자를 누르면 그날로 일정 적기가 열린다(쪽지 모듈이 받는다 · 게임 명령 아님).
function monthGridHTML(model, firstId) {
  const today = model.allDays[0];
  if (!today) return '';
  const weeks = Math.ceil((model.todayDow + model.span) / 7);
  const byDay = new Map();
  for (const item of model.items) {
    if (!byDay.has(item.dayIdx)) byDay.set(item.dayIdx, []);
    byDay.get(item.dayIdx).push(item);
  }
  let cells = '';
  for (let i = 0; i < weeks * 7; i++) {
    const dayIdx = i - model.todayDow;
    const inRange = dayIdx >= 0 && dayIdx < model.span;
    const key = shiftDateKey(today.dateKey, dayIdx);
    const month = Number(key.slice(5, 7)), dom = Number(key.slice(8, 10));
    const label = (i === 0 || dom === 1 ? month + '/' : '') + dom;
    const full = month + '월 ' + dom + '일';
    const dayHead = inRange
      ? '<button type="button" class="wmonth-day" data-planner="event-new" data-date="' + key + '" title="' + h(full) + '에 일정 적기" aria-label="' + h(full) + '에 일정 적기">' + h(label) + (dayIdx === 0 ? '<i>오늘</i>' : '') + '</button>'
      : '<span class="wmonth-day">' + h(label) + '</span>';
    const chips = inRange ? (byDay.get(dayIdx) || []).map(item => chipHTML(item, firstId, ' wmonth-chip')).join('') : '';
    cells += '<div class="wmonth-cell' + (dayIdx === 0 ? ' is-today' : '') + (inRange ? '' : ' is-out') + '">' + dayHead + chips + '</div>';
  }
  const last = model.allDays[model.span - 1];
  return '<div class="wmonth" data-sched-view-panel="month" role="region" aria-label="월간 일정표 · ' + h(today.dateLabel + '부터 ' + last.dateLabel + '까지') + '" hidden>' +
    '<div class="wmonth-head" aria-hidden="true">' + WEEK_HEAD.map(day => '<span>' + day + '</span>').join('') + '</div>' +
    '<div class="wmonth-grid">' + cells + '</div>' +
  '</div>';
}

export function weeklyScheduleTabContents(state, action = 'discover-city', view = null) {
  if (!state?.clock) return '<p class="ds-empty ds-empty--inline news-empty-line">아직 게임 시계가 열리지 않았다.</p>';
  // 주간 격자는 앞의 이레만, 월간 보기와 상세 카드는 30일 뒤까지 쓴다.
  const model = weeklyScheduleModel(state, view, {span: SCHEDULE_MONTH_SPAN});
  const firstId = model.items[0]?.id || '';

  const filterBar = '<div class="wsched-bar">' +
    '<span class="ds-segmented ds-segmented--sm wsched-view" role="group" aria-label="일정표 보기">' +
      '<button type="button" class="ds-segmented__item" data-sched-view="week" aria-pressed="true">주간</button>' +
      '<button type="button" class="ds-segmented__item" data-sched-view="month" aria-pressed="false">월간</button>' +
    '</span>' +
    '<div class="ds-chip-group wsched-filters" role="group" aria-label="일정 종류 거르기">' +
      FILTERS.map(([key, label]) =>
        '<button type="button" class="ds-chip ds-chip--sm wsched-filter' + (key === 'all' ? ' is-active' : '') + '" data-sched-filter="' + key + '" aria-pressed="' + (key === 'all' ? 'true' : 'false') + '">' + h(label) + '</button>'
      ).join('') +
    '</div>' +
    '<label class="wsched-daily"><input type="checkbox" class="ds-checkbox-native ds-checkbox--sm" data-sched-daily><span>반복되는 정기 일정</span></label>' +
    '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm wsched-add" data-planner="event-new" title="내 일정 적기">' + dsIcon('plus', {size: 'xs'}) + '일정</button>' +
  '</div>';

  const legend = '<div class="wsched-legend" aria-hidden="true">' +
    '<span><i class="ev-mine"></i>내 일정</span>' +
    '<span><i class="ev-climax"></i>참여 절정</span>' +
    '<span><i class="ev-open"></i>새 소식</span>' +
    '<span><i class="ev-mail"></i>편지 약속</span>' +
    '<span><i class="ev-schedule"></i>정기 일정</span>' +
    '<span><i class="ev-npc"></i>동료 활동</span>' +
    (model.clashes ? '<span class="wsched-clash-note">' + icon('alert-circle') + '겹침 ' + h(model.clashes) + '칸</span>' : '') +
  '</div>';

  const dayHeads = model.days.map(day =>
    '<div class="wsched-day-hd' + (day.today ? ' is-today' : '') + '">' +
      '<span>' + h(day.date) + '</span>' +
      '<small>' + h(day.weekday) + (day.today ? '·오늘' : '') + '</small>' +
    '</div>'
  ).join('');

  const gridRows = model.periods.map(period => {
    const isNowRow = period.id === model.nowPeriod;
    const cellsHTML = model.days.map(day => {
      const list = model.cells.get(day.idx + ':' + period.id) || [];
      const isNowCell = day.today && isNowRow;
      const clash = list.length >= 2;
      const chips = list.map(item => chipHTML(item, firstId)).join('');
      return '<div class="wsched-cell' + (isNowCell ? ' is-now' : '') + (day.today ? ' is-today' : '') + '">' +
        (isNowCell ? '<span class="wsched-now-tag"><span class="ds-badge ds-badge--dot" data-tone="accent" aria-hidden="true"></span> ' + h(model.nowTime) + '</span>' : '') +
        (clash ? '<span class="wsched-cell-clash" data-sched-clash>' + icon('alert-circle') + h(list.length) + '건</span>' : '') +
        chips +
      '</div>';
    }).join('');
    return '<div class="wsched-row">' +
      '<div class="wsched-period' + (isNowRow ? ' is-now' : '') + '"><b>' + h(period.label) + '</b><small>' + h(period.hours) + '</small></div>' +
      cellsHTML +
    '</div>';
  }).join('');

  const grid = '<div class="wsched-grid" data-sched-view-panel="week" role="region" aria-label="일주일 시간별 일정표">' +
    '<div class="wsched-head"><div class="wsched-corner">시간대</div>' + dayHeads + '</div>' +
    gridRows +
  '</div>';

  const details = model.items.length
    ? '<div class="wsched-details" data-sched-details>' + model.items.map(item => detailCardHTML(state, item, model.allDays, action, item.id !== firstId)).join('') + '</div>'
    : '<p class="ds-empty ds-empty--compact wsched-empty" data-empty-art="calendar">앞으로 한 달 동안 잡힌 일정이 없다. 「+ 일정」으로 직접 적거나, 마을을 둘러보고 편지 약속을 잡으면 이곳에 오른다.</p>';

  // 기존 정기 일정 상세 목록 + 동료 수련·독립 활동 접힘 보존
  const source = state.pendingReply ? {...state, pendingReply: undefined} : state;
  const count = discoveredSchedules(source).filter(row => !row.complete && (!row.floor || row.place === source.place)).length + mailAppointmentSchedules(source).length;
  const open = scheduleOpenCount(state);
  const listFold = '<details class="news-more news-fold" data-news-fold="schedule"><summary>' +
    icon('calendar') + '<span>알아둔 정기 일정 · 동료와 할 수 있는 일</span><span class="news-fold-n">' + h(count) + '</span>' +
    (open ? '<span class="news-fold-now">지금 참여 ' + h(open) + '</span>' : '') +
    '</summary><div class="news-fold-body">' + schedulePopupContents(state, action) + npcGrowthPopupSection(state, action) + '</div></details>';

  return '<div class="wsched" data-weekly-schedule>' + filterBar + legend + grid + monthGridHTML(model, firstId) + details + listFold + '</div>';
}

export function weeklyScheduleCount(state, view = null) {
  if (!state?.clock) return 0;
  return weeklyScheduleModel(state, view).items.filter(item => !item.recurring && !item.past).length;
}
