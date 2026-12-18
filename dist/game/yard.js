// 뒤뜰. 0층 길드 뒤편의 고양이 방·텃밭·연구실이다. 이 모듈은 텃밭을 맡는다.
// 상태는 tower.yard에 두어 되돌리기·백업·장면 재생성에 함께 들어간다.
//   plots    밭 칸 [{seed:null} | {seed,at,boost,wet}]
//            seed 심은 씨앗 id · at 심은 누적 게임 분 · boost 물로 앞당긴 분 · wet 마지막으로 물 준 게임 날짜(-1 없음)
//   seen     한 번이라도 심어 본 씨앗 id
//   fetchDay 물어오기 고양이가 마지막으로 씨앗을 물어 온 게임 날짜
//   log      뒤뜰 일지(최근 20줄)
//   lab      연구실 {task:기존 단일 연구|null, done:[연구 id], tasks?:{medicine,equipment,other}}
//   kitchen  주방 {v,stoves,meal} (kitchen.js). 처음 주방을 쓸 때 생긴다
//   home     함께 사는 사람 {mate:동거인 이름|null, solo:동거인이 없어도 내 캐릭터가 돌아다니는지}. 없으면 둘 다 꺼진 것으로 본다
// 창의 버튼은 턴과 게임 시간을 쓰지 않는다. 탑 밖(0층과 도시)에서만 돌본다.
import {GARDEN_CROPS,gardenCropBySeed,SEASON_MINUTES,WATER_MINUTES,YARD_EXPAND_BASE,YARD_EXPAND_LEVEL,YARD_EXPAND_STEP,YARD_LAB_FLOOR,YARD_MAX_PLOTS,YARD_PLOTS,zoneSeed} from './yard-data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {backyardDay,backyardMinutes,worldTime} from './world-clock.js';
import {combatEngaged} from './combat-rules.js';
import {getCharacterLevel} from './character-progression.js';
import {atBackyard,catDuties,josa,nestOpen} from './cats.js';
import {LAB_KIND_LABEL,LAB_PROJECTS,LAB_WORKBENCHES,labProjectById,labResearched,labTasks,labWorkbenchForProject} from './lab-data.js';
import {initialRanch,restoreRanch,validRanch} from './ranch.js';
import {validKitchen} from './kitchen-meal.js';
import {kitchenDishByItem} from './kitchen-data.js';
import {restoreGate,validGate} from './gate-notes-data.js';
import {validAnnex} from './annex-data.js';
import {validPetRoom} from './pet-room-data.js';
import {validWardrobe} from './wardrobe-state.js';
import {COMPOST_SPEC,hasYardUpgrade,validYardUpgrades} from './yard-upgrades-data.js';

export {GARDEN_CROPS,gardenCropBySeed,YARD_PLOTS} from './yard-data.js';

const LOG_LIMIT = 20;
const LAP_MINUTES = 6*60;
const LEAD_MINUTES = 3*60;
const MIN_GROW = 6*60;
const floorZone = new Map(TOWER_FLOORS.map(f=>[f.floor,f.zoneId]));

const yard = state=>state?.tower?.yard || null;
const nowMinutes = state=>backyardMinutes(state?.clock);
const today = state=>backyardDay(state?.clock);
const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

// ------------------------------------------------------------------ 저장 상태

export function initialYard() {
  return {v:1,plots:Array.from({length:YARD_PLOTS},()=>({seed:null})),seen:[],fetchDay:-1,log:[],lab:{task:null,done:[]},ranch:initialRanch()};
}

export function restoreYard(tower) {
  if (tower && typeof tower==='object' && !Object.hasOwn(tower,'yard')) tower.yard=initialYard();
  if (plain(tower?.yard) && !Object.hasOwn(tower.yard,'lab')) tower.yard.lab={task:null,done:[]};
  if (plain(tower?.yard)) {
    restoreRanch(tower.yard);
    if (Object.hasOwn(tower.yard,'gate')) restoreGate(tower.yard);
  }
}

function validPlot(plot) {
  if (!plain(plot)) return false;
  if (plot.seed===null) return Object.keys(plot).length===1;
  const crop=gardenCropBySeed.get(plot.seed);
  const len=Object.keys(plot).length;
  const validLen=len===4 || (len===5 && (plot.compost===1 || plot.compost===2));
  return Boolean(crop) && whole(plot.at) && whole(plot.boost) && plot.boost<=crop.grow-MIN_GROW &&
    Number.isSafeInteger(plot.wet) && plot.wet>=-1 && validLen;
}

function validLab(lab) {
  if (!plain(lab) || !Array.isArray(lab.done) || new Set(lab.done).size!==lab.done.length || !lab.done.every(id=>labProjectById.has(id))) return false;
  const validTask=t=>t===null || (plain(t) && labProjectById.has(t.id) && !lab.done.includes(t.id) && whole(t.at) && whole(t.ready) && t.ready>t.at && Object.keys(t).length===3);
  if (!Object.hasOwn(lab,'tasks')) return Object.keys(lab).length===2 && validTask(lab.task);
  if (Object.keys(lab).length!==3 || lab.task!==null || !plain(lab.tasks) || Object.keys(lab.tasks).length!==3) return false;
  return LAB_WORKBENCHES.every(({id})=>Object.hasOwn(lab.tasks,id) && validTask(lab.tasks[id]) &&
    (!lab.tasks[id] || labWorkbenchForProject(labProjectById.get(lab.tasks[id].id))===id));
}

// 동거인은 호감도나 관계 단계와 무관하게 누구든 정할 수 있다. 싫어하는 사이여도 같이 살 수는 있다.
const validMateName = name=>typeof name==='string' && name.length>0 && name.length<=40 && name===name.trim() && !/[\u0000-\u001f\u007f]/u.test(name);
const validHome = home=>plain(home) && Object.keys(home).length===2 && (home.mate===null || validMateName(home.mate)) && typeof home.solo==='boolean';

export function validYard(y) {
  if (y===undefined) return true;
  if (!plain(y) || y.v!==1) return false;
  if (!Array.isArray(y.plots) || y.plots.length<YARD_PLOTS || y.plots.length>YARD_MAX_PLOTS || !y.plots.every(validPlot)) return false;
  if (!Array.isArray(y.seen) || new Set(y.seen).size!==y.seen.length || !y.seen.every(id=>gardenCropBySeed.has(id))) return false;
  if (!(Number.isSafeInteger(y.fetchDay) && y.fetchDay>=-1)) return false;
  if (!(Array.isArray(y.log) && y.log.length<=LOG_LIMIT && y.log.every(line=>typeof line==='string' && line.length<=240))) return false;
  if (y.lab!==undefined && !validLab(y.lab)) return false;
  if (y.home!==undefined && !validHome(y.home)) return false;
  if (y.kitchen!==undefined && !validKitchen(y.kitchen)) return false;
  if (y.gate!==undefined && !validGate(y.gate)) return false;
  if (y.annex!==undefined && !validAnnex(y.annex)) return false;
  if (y.petRoom!==undefined && !validPetRoom(y.petRoom)) return false;
  if (y.upgrades!==undefined && !validYardUpgrades(y.upgrades)) return false;
  if (y.wardrobe!==undefined && !validWardrobe(y.wardrobe)) return false;
  return validRanch(y.ranch) && (!y.ranch?.housemateMount || y.ranch.housemateMount.person===y.home?.mate);
}

// ------------------------------------------------------------------ 함께 사는 사람
// 뒤뜰 창에서 고른다. 턴과 게임 시간을 쓰지 않고, 탑 안에서도 바꿀 수 있다.

export function yardHome(state) {
  const home=state?.tower?.yard?.home;
  return validHome(home) ? {mate:home.mate,solo:home.solo} : {mate:null,solo:false};
}

export function setHousemate(state,name) {
  const yard=state?.tower?.yard;
  if (!plain(yard) || !yardOpen(state)) throw new Error('뒤뜰이 열린 뒤에 정할 수 있어.');
  const mate=typeof name==='string' && name.trim() ? name.trim() : null;
  if (mate!==null && !validMateName(mate)) throw new Error('동거인으로 정할 수 없는 이름이야.');
  if (mate!==null && mate===state.player?.name) throw new Error('나 자신을 동거인으로 정할 수는 없어.');
  if (yard.ranch?.housemateMount && yard.ranch.housemateMount.person!==mate) delete yard.ranch.housemateMount;
  yard.home={...yardHome(state),mate};
  return mate ? josa(mate,'과','와')+' 함께 살기로 했다.' : '동거인을 비워 두었다.';
}

export function setSoloWalk(state,on) {
  const yard=state?.tower?.yard;
  if (!plain(yard) || !yardOpen(state)) throw new Error('뒤뜰이 열린 뒤에 정할 수 있어.');
  yard.home={...yardHome(state),solo:Boolean(on)};
  return on ? '동거인이 없어도 뒤뜰을 돌아다니기로 했다.' : '혼자서는 뒤뜰 맵에 나타나지 않기로 했다.';
}

// 뒤뜰 맵에 나타날 사람. 동거인을 정했거나 혼자 돌아다니기를 켰으면 내 캐릭터가 나온다.
// 내 캐릭터 그림은 의상실 보관함에서 고른 통짜 그림(player.yardSprite)이다. 없으면 여기서는 나오지 않고, 의상실 차림을 입었으면 ui/wardrobe-render.js가 구운 시트로 바꿔 내보낸다.
export function yardCast(state) {
  if (!yardOpen(state)) return {player:false,sheet:null,mate:null,visitors:[]};
  const home=yardHome(state), sheet=typeof state.player?.yardSprite==='string' && state.player.yardSprite ? state.player.yardSprite : null;
  return {player:Boolean(sheet) && (Boolean(home.mate) || home.solo),sheet,mate:home.mate,visitors:yardDropIns(state).filter(name=>name!==home.mate)};
}

// 비고정 NPC: 탑을 떠도는 상인 마고(고양이 수인)와 도톰(햄스터)이 가끔 뒤뜰에 들러 잠시 돌아다닌다.
// 게임 날마다 저장 기록별로 정해진다(다시 열어도 같다). 들르는 날이면 hours 범위 안 어느 정시에 와서 stay시간 머문다.
// 같은 시간에 평상 손님으로 와 있으면 뒤뜰에는 나오지 않는다(한 사람이 두 곳에 있지 않게).
export const YARD_DROP_INS = Object.freeze([
  Object.freeze({name:'마고',rate:0.4,hours:[9,17],stay:3}),
  Object.freeze({name:'도톰',rate:0.4,hours:[8,16],stay:3}),
]);
export function yardDropIns(state) {
  if (!yardOpen(state) || !state?.clock) return [];
  let now;
  try { now=worldTime(state); } catch { return []; }
  if (!Number.isFinite(now?.day) || !Number.isFinite(now?.hour)) return [];
  const atPorch=new Set((state.tower?.yard?.gate?.guests || []).map(guest=>guest?.person));
  return YARD_DROP_INS.filter(({name,rate,hours:[from,to],stay})=>{
    const seed=String(state.id)+'/yard-drop-in/'+now.day+'/'+name;
    if (hashSeed(seed)/4294967296>=rate) return false;
    const start=from+hashSeed(seed+'/hour')%(to-from);
    return now.hour>=start && now.hour<start+stay && !atPorch.has(name);
  }).map(({name})=>name);
}

// ------------------------------------------------------------------ 조회

export const yardOpen = state=>nestOpen(state);
export const labOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(YARD_LAB_FLOOR));

function placeFloor(state) {
  const match=/^tower(\d+)$/u.exec(state.place || '');
  return match ? Number(match[1]) : null;
}
// 탑 1층 이상과 곁방은 탑 안이다. 0층 문턱도시와 바깥 도시는 탑 밖이다.
export function insideTower(state) {
  const floor=placeFloor(state);
  return floor!==null && floor>0;
}
export const tendingRemotely = state=>!atBackyard(state);

// 지금 돌볼 수 없는 까닭. 돌볼 수 있으면 빈 문자열.
export function yardBlock(state) {
  if (!yard(state) || !yardOpen(state)) return '녹종의 숲(1~10층)을 공략하면 뒤뜰이 열린다.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전 중에는 뒤뜰을 돌볼 수 없어.';
  if (insideTower(state)) return '탑 안에서는 볼 수만 있어. 0층이나 도시에서 돌볼 수 있어.';
  return '';
}

function effectivePlotBoost(state,plot,crop,now) {
  if (!hasYardUpgrade(state,'garden-well')) return plot.boost;
  const compostBoost=plot.compost ? (COMPOST_SPEC[plot.compost]?.boostMin || 0) : 0;
  const manualWater=Math.max(0,plot.boost-compostBoost);
  const perDay=WATER_MINUTES+(catDuties(state).lead ? LEAD_MINUTES : 0);
  const days=Math.max(1,Math.floor(Math.max(0,now-plot.at)/(24*60))+1);
  return Math.min(crop.grow-MIN_GROW,compostBoost+Math.max(manualWater,days*perDay));
}
function readyAt(state,plot,crop,now) {
  return plot.at+Math.max(MIN_GROW,crop.grow-effectivePlotBoost(state,plot,crop,now));
}
function seasonLength(state) {
  const base=SEASON_MINUTES*(hasYardUpgrade(state,'garden-greenhouse') ? 2 : 1);
  return base+(catDuties(state).lap ? LAP_MINUTES : 0);
}

// 레벨 100 이상이면 8칸으로 확장되고, 100에서 20레벨이 오를 때마다 1칸씩 더 열린다(최대 13칸).
export function yardPlotCount(state) {
  const level=state ? getCharacterLevel(state) : 1;
  if (level<YARD_EXPAND_LEVEL) return YARD_PLOTS;
  return Math.min(YARD_MAX_PLOTS,YARD_EXPAND_BASE+Math.floor((level-YARD_EXPAND_LEVEL)/YARD_EXPAND_STEP));
}
export function yardNextExpand(state) {
  const cur=Math.max(yard(state)?.plots?.length || YARD_PLOTS,yardPlotCount(state));
  if (cur>=YARD_MAX_PLOTS) return null;
  if (cur<YARD_EXPAND_BASE) return {level:YARD_EXPAND_LEVEL,plots:YARD_EXPAND_BASE};
  return {level:YARD_EXPAND_LEVEL+(cur-YARD_EXPAND_BASE+1)*YARD_EXPAND_STEP,plots:cur+1};
}
function ensurePlots(state) {
  const y=yard(state);
  if (!y) return null;
  const target=Math.max(y.plots.length,yardPlotCount(state));
  while (y.plots.length<target) y.plots.push({seed:null});
  return y.plots;
}

// 창이 읽는 칸 요약. stage 0 심음 · 1 새싹 · 2 자람 · 3 다 자람
export function gardenPlots(state) {
  const y=yard(state);
  if (!y) return [];
  const now=nowMinutes(state), day=today(state), season=seasonLength(state);
  const autoWell=hasYardUpgrade(state,'garden-well');
  const hasCompostUpgrade=hasYardUpgrade(state,'garden-compost');
  const count=Math.max(y.plots.length,yardPlotCount(state));
  return Array.from({length:count},(_,index)=>{
    const plot=y.plots[index] || {seed:null};
    if (!plot.seed) return {index,empty:true};
    const crop=gardenCropBySeed.get(plot.seed);
    const ready=readyAt(state,plot,crop,now), total=Math.max(1,ready-plot.at);
    const progress=Math.max(0,Math.min(1,(now-plot.at)/total));
    const done=now>=ready;
    const watered=autoWell || plot.wet===day;
    return {
      index,empty:false,crop,readyAt:ready,ready:done,progress,
      stage:done ? 3 : progress>=.5 ? 2 : progress>=.15 ? 1 : 0,
      left:Math.max(0,ready-now),
      inSeason:done && now<=ready+season,
      seasonLeft:done ? Math.max(0,ready+season-now) : season,
      wateredToday:watered,
      autoWatered:autoWell,
      canWater:!done && !watered,
      compost:plot.compost || 0,
      canCompost:hasCompostUpgrade && !done && !plot.compost,
    };
  });
}

export function gardenReadyCount(state) {
  return gardenPlots(state).filter(plot=>plot.ready).length;
}

// 가방에 있는 심을 수 있는 씨앗.
export function seedBag(state) {
  return GARDEN_CROPS.map(crop=>({crop,count:state.items?.[crop.seedId] || 0})).filter(entry=>entry.count>0);
}

export function yardLog(state) {
  return yard(state)?.log || [];
}

// ------------------------------------------------------------------ 행동

function note(state,text) {
  const y=yard(state);
  y.log.unshift(text.slice(0,240));
  y.log.length=Math.min(y.log.length,LOG_LIMIT);
  return text;
}
const where = state=>tendingRemotely(state) ? '관리인에게 맡겼다 · ' : '';
function plotAt(state,index) {
  const plots=ensurePlots(state);
  const plot=plots?.[index];
  if (!plot) throw new Error('없는 밭 칸이야.');
  return plot;
}
function guard(state) {
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}
function addItem(state,id,qty) {
  const next=(state.items[id] || 0)+qty;
  if (!Number.isSafeInteger(next)) throw new Error('가방이 가득 찼어.');
  state.items[id]=next;
}

export function plantSeed(state,index,seedId) {
  guard(state);
  const plot=plotAt(state,index), crop=gardenCropBySeed.get(seedId);
  if (plot.seed) throw new Error('이미 무언가 자라고 있어.');
  if (!crop) throw new Error('텃밭에 심을 수 있는 씨앗이 아니야.');
  if (!((state.items[seedId] || 0)>0)) throw new Error(josa(crop.seedName,'이','가')+' 없어.');
  state.items[seedId]--;
  yard(state).plots[index]={seed:seedId,at:nowMinutes(state),boost:0,wet:-1};
  const y=yard(state);
  if (!y.seen.includes(seedId)) y.seen.push(seedId);
  return note(state,where(state)+(index+1)+'번 칸에 '+josa(crop.seedName,'을','를')+' 심었다');
}

export function waterPlot(state,index) {
  guard(state);
  const plot=plotAt(state,index);
  const view=gardenPlots(state)[index];
  if (!plot.seed) throw new Error('빈 칸이야.');
  if (view.ready) throw new Error('다 자랐어. 거두기만 하면 돼.');
  if (view.wateredToday) throw new Error('오늘은 이미 물을 줬어.');
  const crop=view.crop, lead=catDuties(state).lead;
  const extra=WATER_MINUTES+(lead ? LEAD_MINUTES : 0);
  plot.boost=Math.min(crop.grow-MIN_GROW,plot.boost+extra);
  plot.wet=today(state);
  return note(state,where(state)+(index+1)+'번 칸 '+crop.name+'에 물을 줬다'+(lead ? ' · '+josa(lead.name,'이','가')+' 고랑을 순찰했다' : ''));
}

export function waterAll(state) {
  guard(state);
  const plots=gardenPlots(state).filter(plot=>!plot.empty && plot.canWater);
  if (!plots.length) throw new Error('물을 줄 칸이 없어.');
  plots.forEach(plot=>waterPlot(state,plot.index));
  return plots.length+'칸에 물을 줬다';
}

// 발효 퇴비 화단: 목장의 말 거름(1단계 · −12h) 또는 고급 발효 퇴비(2단계 · −18h)를 투입해 성장 단축 + 수확 +1개.
export function compostPlot(state,index,kind='auto') {
  guard(state);
  if (!hasYardUpgrade(state,'garden-compost')) throw new Error('먼저 발효 퇴비 화단을 지어야 해.');
  const plot=plotAt(state,index);
  const view=gardenPlots(state)[index];
  if (!plot.seed) throw new Error('빈 칸이야.');
  if (view.ready) throw new Error('다 자란 칸에는 퇴비를 줄 필요가 없어.');
  if (plot.compost) throw new Error('이 칸에는 이미 발효 퇴비를 뿌렸어.');
  const rich=COMPOST_SPEC[2], manure=COMPOST_SPEC[1];
  const haveRich=(state.items?.[rich.id] || 0)>0;
  const haveManure=(state.items?.[manure.id] || 0)>0;
  let chosen=null;
  if (kind==='rich' || kind===2) chosen=haveRich ? rich : null;
  else if (kind==='manure' || kind===1) chosen=haveManure ? manure : null;
  else chosen=haveRich ? rich : haveManure ? manure : null;
  if (!chosen) throw new Error('가방에 목장 말 거름이나 고급 발효 퇴비가 없어.');
  state.items[chosen.id]--;
  if (state.items[chosen.id]<=0) delete state.items[chosen.id];
  const crop=view.crop;
  plot.boost=Math.min(crop.grow-MIN_GROW,plot.boost+chosen.boostMin);
  plot.compost=chosen.tier;
  return note(state,where(state)+(index+1)+'번 칸 '+crop.name+'에 '+josa(chosen.name,'을','를')+' 뿌렸다 · 성장 단축 & 수확 +1');
}

export function harvestPlot(state,index) {
  guard(state);
  const plot=plotAt(state,index);
  const view=gardenPlots(state)[index];
  if (!plot.seed) throw new Error('빈 칸이야.');
  if (!view.ready) throw new Error('아직 덜 자랐어.');
  const crop=view.crop, roll=hashSeed(String(state.id)+'/yard/'+index+'/'+plot.at);
  const duties=catDuties(state);
  let qty=crop.kind==='material' && view.inSeason ? 3 : 2;
  const hunted=Boolean(duties.hunter) && roll%4===0;
  if (hunted) qty++;
  const composted=plot.compost===1 || plot.compost===2;
  if (composted) qty+=COMPOST_SPEC[plot.compost].bonusQty;
  const id=view.inSeason ? crop.ripeId : crop.cropId;
  const name=view.inSeason ? crop.ripeName : crop.name;
  const bonusSeed=hashSeed(String(state.id)+'/yard-seed-bonus/'+index+'/'+plot.at)%2===0 ? 1 : 0;
  const seedQty=(view.inSeason ? 1 : 0)+bonusSeed;
  addItem(state,id,qty);
  if (seedQty>0) addItem(state,crop.seedId,seedQty);
  yard(state).plots[index]={seed:null};
  const parts=[name+' '+qty+'개'];
  if (seedQty>0) parts.push(crop.seedName+' '+seedQty+'개');
  let text=where(state)+(index+1)+'번 칸 수확 · '+parts.join(' · ');
  if (view.inSeason) text+=' · 제철';
  if (composted) text+=' · 발효 퇴비 +1';
  if (hunted) text+=' · '+josa(duties.hunter.name,'이','가')+' 해충을 쫓아 1개 더';
  return note(state,text);
}

export function harvestAll(state) {
  guard(state);
  const plots=gardenPlots(state).filter(plot=>plot.ready);
  if (!plots.length) throw new Error('거둘 칸이 없어.');
  return plots.map(plot=>harvestPlot(state,plot.index)).length+'칸을 거뒀다';
}

// 물어오기 고양이가 하루 한 번 심어 본 씨앗 하나를 물어 온다.
export function fetchState(state) {
  const y=yard(state), duty=catDuties(state).fetch;
  if (!y || !duty) return {ok:false,hidden:true};
  if (!y.seen.length) return {ok:false,duty,reason:'텃밭에 씨앗을 한 번 심어 봐야 어떤 씨앗인지 안다.'};
  if (y.fetchDay===today(state)) return {ok:false,duty,reason:'오늘 몫은 이미 받았어.'};
  const reason=yardBlock(state);
  if (reason) return {ok:false,duty,reason};
  return {ok:true,duty};
}
export function claimFetch(state) {
  const check=fetchState(state);
  if (!check.ok) throw new Error(check.reason || '물어 온 씨앗이 없어.');
  const y=yard(state), day=today(state);
  const seedId=y.seen[hashSeed(String(state.id)+'/yard-fetch/'+day)%y.seen.length];
  const crop=gardenCropBySeed.get(seedId);
  addItem(state,seedId,1);
  y.fetchDay=day;
  return note(state,josa(check.duty.name,'이','가')+' '+josa(crop.seedName,'을','를')+' 물어 왔다');
}

// ------------------------------------------------------------------ 탑에서 씨앗 얻기

// 층을 처음 공략하면 절반 확률로 그 구역 씨앗 하나. 슬롯과 층으로 정해져 다시 굴려지지 않는다.
export function yardSeedOnClear(state,floor) {
  const seed=zoneSeed(floorZone.get(floor));
  if (!seed || hashSeed(String(state.id)+'/yard-seed/'+floor)%2!==0) return '';
  if (!Number.isSafeInteger((state.items[seed.id] || 0)+1)) return '';
  state.items[seed.id]=(state.items[seed.id] || 0)+1;
  return josa(seed.name,'을','를')+' 주웠다';
}

// 채집할 때 1/3 확률로 그 구역 씨앗 하나가 함께 나온다.
export function yardSeedHarvest(state,encounter) {
  if (!encounter?.rewards?.length) return encounter;
  const seed=zoneSeed(floorZone.get(state.tower?.activeFloor));
  if (!seed || hashSeed(String(state.id)+'/yard-gather/'+encounter.id)%3!==0) return encounter;
  if (!Number.isSafeInteger((state.items[seed.id] || 0)+1)) return encounter;
  const line=seed.name+' 1개도 함께 주웠다';
  return {...encounter,rewards:[...encounter.rewards,{id:seed.id,name:seed.name}],receipt:encounter.receipt+' · '+line,prose:encounter.prose+' '+line+'.'};
}

// ------------------------------------------------------------------ 연구실

const lab = state=>yard(state)?.lab || null;
const CURIOUS_MINUTES = 6*60;
const MIN_RESEARCH = 6*60;
const owned = (state,ids)=>ids.some(id=>(state.items?.[id] || 0)>0);

// 연구 시간. 호기심냥 고양이가 책상에 있으면 6시간 줄어든다.
export function researchMinutes(state,project) {
  const curious=catDuties(state).curious;
  return Math.max(MIN_RESEARCH,project.minutes-(curious ? CURIOUS_MINUTES : 0));
}

export function labBlock(state) {
  if (!labOpen(state)) return '물레방앗골(11~'+YARD_LAB_FLOOR+'층)을 공략하면 연구실이 열린다.';
  return yardBlock(state);
}

// 연구대 위 과제. 시간이 다 되면 done으로 옮기고 작업대 슬롯을 비운다.
function ensureLabTasks(state) {
  const l=lab(state);
  if (!l.tasks) {
    l.tasks=Object.fromEntries(labTasks(state).map(({bench,task})=>[bench,task]));
    l.task=null;
  }
  return l;
}

export function settleLabResearch(state) {
  const l=lab(state);
  if (!l) return false;
  const now=nowMinutes(state);
  const ready=labTasks(state).filter(({task})=>task && now>=task.ready);
  if (!ready.length) return false;
  ensureLabTasks(state);
  for (const {bench,task} of ready) {
    if (!l.done.includes(task.id)) {
      note(state,'연구 완료 · '+labProjectById.get(task.id).result.name);
      l.done.push(task.id);
    }
    l.tasks[bench]=null;
  }
  return true;
}

function settle(state) {
  ensureLabTasks(state);
  settleLabResearch(state);
}

// 연구가 완료되면 제작법이 즉시 열리고 작업대 슬롯에서 자동으로 빠진다(진행 중인 과제만 슬롯에 표시).
export function labBenches(state) {
  const now=nowMinutes(state);
  return labTasks(state).map(({bench,task:t})=>({bench,...(t && now<t.ready ? {
    project:labProjectById.get(t.id),done:false,left:Math.max(0,t.ready-now),
    progress:Math.max(0,Math.min(1,(now-t.at)/(t.ready-t.at))),
  } : {project:null,done:false,left:0,progress:0})}));
}
export function labBench(state,benchId=null) {
  return labBenches(state).find(row=>row.project && (!benchId || row.bench===benchId)) || null;
}
export const labReadyCount=state=>labBenches(state).filter(row=>row.done).length;

// 창이 읽는 연구 목록. 아직 오르지 않은 구역은 숨긴다.
export function labProjects(state) {
  const top=state.tower?.highestFloor ?? 0, coins=state.field?.coins ?? 0;
  const activeTasks=labTasks(state);
  // 음식은 주방에서 만든다. 이미 진행 중인 연구의 시간·취소·완료 기록만 그대로 유지한다.
  return LAB_PROJECTS.filter(project=>(project.startFloor<=Math.max(1,top) && !kitchenDishByItem.has(project.result.id)) || activeTasks.some(({task})=>task?.id===project.id)).map(project=>{
    const needs=project.needs.map(need=>({name:need.name,ok:owned(state,need.ids)}));
    const done=labResearched(state,project.id);
    const bench=labWorkbenchForProject(project);
    const task=activeTasks.find(row=>row.bench===bench)?.task;
    const busy=task && nowMinutes(state)<task.ready;
    const active=task?.id===project.id && !done;
    const missing=needs.find(need=>!need.ok);
    const blocked=done ? '' : active ? '이미 이 과제를 연구 중이야.' : missing ? missing.name+' 본보기가 필요해.' : busy ? LAB_WORKBENCHES.find(row=>row.id===bench).name+'의 연구대가 비어야 해.' : coins<project.coins ? '연구비 동화 '+project.coins+'닢이 필요해.' : '';
    return {project,bench,kind:LAB_KIND_LABEL[project.kind],needs,done,active,blocked,minutes:researchMinutes(state,project)};
  });
}

export const LAB_RESEARCH_TOTAL = LAB_PROJECTS.filter(project=>!kitchenDishByItem.has(project.result.id)).length;
export function labDoneCount(state) {
  return LAB_PROJECTS.filter(project=>!kitchenDishByItem.has(project.result.id) && labResearched(state,project.id)).length;
}

export function startResearch(state,id) {
  const reason=labBlock(state);
  if (reason) throw new Error(reason);
  settle(state);
  const view=labProjects(state).find(row=>row.project.id===id);
  if (!view) throw new Error('아직 연구할 수 없는 과제야.');
  if (view.done) throw new Error('이미 연구를 마쳤어.');
  if (view.blocked) throw new Error(view.blocked);
  const now=nowMinutes(state);
  state.field.coins-=view.project.coins;
  lab(state).tasks[view.bench]={id,at:now,ready:now+view.minutes};
  return note(state,where(state)+'연구 시작 · '+view.project.result.name+' ('+view.kind+') · 연구비 '+view.project.coins+'닢');
}

export function cancelResearch(state,benchId=null,expectedId=null) {
  const reason=labBlock(state);
  if (reason) throw new Error(reason);
  settle(state);
  const active=labTasks(state).filter(row=>row.task);
  if (!benchId && active.length>1) throw new Error('취소할 작업대를 골라 줘.');
  const selected=active.find(row=>!benchId || row.bench===benchId);
  const t=selected?.task;
  if (!t || (expectedId && t.id!==expectedId)) throw new Error('진행 중인 연구가 바뀌었어. 작업대를 다시 확인해 줘.');
  const project=labProjectById.get(t.id);
  state.field.coins+=project.coins;
  lab(state).tasks[selected.bench]=null;
  return note(state,where(state)+'연구 취소 · '+project.result.name+' · 연구비 '+project.coins+'닢을 돌려받았다');
}
