import {adventureDay,worldTime} from './world-clock.js';

const morning=Object.freeze({period:'아침',hour:9,time:'09:00'});
export const annexWritingTime=()=>morning;

// 이전 세이브의 작성 시각은 원문과 함께 보존한다.
const savedTimes=new Map([[morning.time,morning.period],['07:00','아침'],['13:00','낮'],['22:00','밤']]);
export const validDiaryTime=entry=>savedTimes.has(entry.writtenAt) && savedTimes.get(entry.writtenAt)===entry.time;

export function annexDiarySchedule(state,name) {
  const slot=annexWritingTime(name);
  const {hour,minute}=worldTime(state);
  const remaining=(slot.hour-hour)*60-minute;
  return {...slot,day:adventureDay(state.clock),remaining,due:remaining<=0};
}

// 이미 작성된 일기에만 적용한다. 선물과 원문 다시 받기는 여전히 당일에만 가능하다.
export const isAnnexReplyDay=(schedule,day)=>day===schedule.day || (!schedule.due && day===schedule.day-1);

// 같은 날의 날씨·시각만 작성 시점으로 돌려 읽는다. 실제 시계와 보정 이력은 그대로 둔다.
export function atDiaryTime(state,entry) {
  if (!entry.writtenAt) return state;
  const {hour,minute}=worldTime(state);
  const delta=(Number(entry.writtenAt.slice(0,2))-hour)*60-minute;
  return {...state,clock:{...state.clock,calendarOffsetMinutes:(state.clock.calendarOffsetMinutes ?? 0)+delta}};
}
