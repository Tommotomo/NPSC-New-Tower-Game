import {adventureDay,worldTime} from './world-clock.js';

// 방의 조명이나 친밀도가 바뀌어도 평소 생활 습관은 유지한다.
const morning=Object.freeze({period:'아침',hour:7,time:'07:00'});
const noon=Object.freeze({period:'낮',hour:13,time:'13:00'});
const night=Object.freeze({period:'밤',hour:22,time:'22:00'});
const routines=new Map();
// 일찍 일어나 일과와 출발 준비를 챙기는 사람들
for (const name of ['차무연','사현서','원새벽','백해든','하늘','남라온','도의현','해원결','명이한','미리암','보리 영감','핀'])
  routines.set(name,morning);
// 사람을 만나거나 일하다가 한숨 돌리며 소식을 적는 사람들
for (const name of ['위재이','채이레','위새봄','권파도','연혜성','태사랑','탁나비','강서하','마고','도톰','울바','도레','티스푼 경'])
  routines.set(name,noon);
// 하루를 마친 뒤 혼자 생각을 정리하거나 밤에 활동하는 사람들
for (const name of ['사현우','사공묵','편도아','단우주','천태율','주연호','남궁헌','윤가람','모세','카인','소해','모로','오디'])
  routines.set(name,night);

export const annexWritingTime=name=>routines.get(name) ?? noon;
export const validDiaryTime=entry=>[morning,noon,night].some(slot=>slot.period===entry.time && slot.time===entry.writtenAt);

export function annexDiarySchedule(state,name) {
  const slot=annexWritingTime(name);
  const {hour,minute}=worldTime(state);
  const remaining=(slot.hour-hour)*60-minute;
  return {...slot,day:adventureDay(state.clock),remaining,due:remaining<=0};
}

// 같은 날의 날씨·시각만 작성 시점으로 돌려 읽는다. 실제 시계와 보정 이력은 그대로 둔다.
export function atDiaryTime(state,entry) {
  if (!entry.writtenAt) return state;
  const {hour,minute}=worldTime(state);
  const delta=(Number(entry.writtenAt.slice(0,2))-hour)*60-minute;
  return {...state,clock:{...state.clock,calendarOffsetMinutes:(state.clock.calendarOffsetMinutes ?? 0)+delta}};
}
