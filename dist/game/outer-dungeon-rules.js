import {adventureDay,calendarDayIndex,worldTime} from './world-clock.js';
import {belgoraManaCurfew} from './town-climate.js';
import {endReached,insideOuterDungeon} from './outer-dungeon-state.js';

const DAY = 24 * 60;
const modDay = minutes => ((minutes % DAY) + DAY) % DAY;
const minuteOf = state => {
  const {hour,minute} = worldTime(state);
  return hour * 60 + minute;
};
const night = state => minuteOf(state) >= 19 * 60 || minuteOf(state) < 5 * 60;

export function outerDungeonTide(state,dungeon,minutes=0) {
  if (!dungeon.tide || !state?.clock) return null;
  const now=modDay(minuteOf(state)+minutes);
  let nextEbb=Infinity;
  for (const [start,end] of dungeon.tide.ebb) {
    for (const shift of [0,-DAY]) {
      const from=start+shift,to=end+shift;
      if (now>=from && now<to) return {ebb:true,minutesLeft:to-now,span:end-start};
    }
    nextEbb=Math.min(nextEbb,modDay(start-now)||DAY);
  }
  return {ebb:false,minutesLeft:nextEbb,span:0};
}

export const icePassage=(link)=>link.from+':'+link.to;

export function soundedIce(state,dungeon,link) {
  const day=adventureDay(state.clock);
  const edge=icePassage(link);
  return state.log?.some(row=>row.role==='system' && row.odRoom?.d===dungeon.id && row.odRoom.act==='tap-ice' &&
    row.odRoom.edge===edge && row.odRoom.day===day);
}

export function archiveFoeAwake(state,dungeon,room,day=adventureDay(state.clock)) {
  return state.log?.some(row=>row.role==='system' && row.odRoom?.d===dungeon.id && row.odRoom.room===room && row.odRoom.noiseDay===day);
}

export const initialRuleValue = (rule,bonus=0) => (rule.start ?? rule.max) + bonus;

export function dungeonRuleFailed(rule,value) {
  const limit=rule.limit ?? rule.empty;
  return limit!=null && (limit===rule.max ? value>=limit : value<=limit);
}

export function ruleChangeLabel(rule,delta) {
  return (rule.meterName || rule.name) + (delta < 0 ? ' −'+(-delta) : delta > 0 ? ' +'+delta : ' 그대로');
}

export function dungeonTimeWindow(state,dungeon) {
  if (dungeon.rule.window) {
    const window=dungeon.rule.window;
    const now=minuteOf(state);
    const closed=now<window.open || now>=window.close;
    return {...window,closed,minutesLeft:closed ? 0 : window.close-now,status:closed ? window.closedStatus : window.status};
  }
  if (dungeon.rule.id==='waterclock') {
    const open=12*60,close=18*60,now=minuteOf(state);
    const closed=now<open || now>=close;
    return {open,close,closed,minutesLeft:closed ? 0 : close-now,reason:'waterclock',
      status:closed ? '정오 종~저녁 종(12:00~18:00) 개방' : '저녁 종 18:00',
      blocked:'수로교 점검 통로는 정오 종부터 18시 저녁 종까지만 열려.',
      prose:'저녁 종과 함께 막이판 아래로 물이 밀려든다. 수문지기가 안쪽까지 밧줄을 던져 일행을 점검문 밖으로 데리고 나온다.',
      receipt:'저녁 물시계 종이 울려 수로교 점검문으로 돌아왔다'};
  }
  if (dungeon.rule.id === 'light') {
    return {close:5 * 60,open:19 * 60,closed:!night(state),reason:'dawn',
      status:night(state) ? '새벽 5시 전에 귀환' : '밤 19시~새벽 5시 개방',
      blocked:'반딧불 물길은 밤 19시부터 새벽 5시까지 열려.',
      prose:'새벽빛에 마지막 반딧불이 흩어지자 늪배 사공이 일행을 말뚝 바깥으로 데리고 나온다.',
      receipt:'새벽이 되어 늪배 사공과 반딧불 길로 돌아왔다'};
  }
  if (dungeon.rule.id === 'knot') {
    // 정본은 종 시각을 정하지 않았다. 평소 18시, 늦는 동안에는 15분 뒤에 울린다.
    const corrected = endReached(state,dungeon.id);
    const close = 18 * 60 + (corrected ? 0 : 15);
    const open = 19 * 60;
    const now = minuteOf(state);
    return {close,open,closed:now >= close && now < open,reason:'bell',
      status:'줄 회합 종 '+(corrected?'18:00':'18:15 · 지연'),
      blocked:'줄 회합 중이야. 19시까지 사슬길이 닫혀.',
      prose:'줄 회합 종이 세 번 울린다. 톱니지기가 사슬에서 손을 떼라는 신호를 보내고 일행이 선반 밖으로 올라온다.',
      receipt:'줄 회합 종이 울려 돌톱니 유적으로 돌아왔다'};
  }
  return null;
}

function windBlowsIntoKiln(state,rule,minutes=0) {
  const [start,end]=rule.redHours;
  const arrival=modDay(minuteOf(state)+minutes);
  return arrival>=start*60 && arrival<end*60;
}

export const carriesDungeonTool=(state,id)=>Boolean(id && state.items?.[id]>0);
export const notaryPresent=run=>run.notaryRoom===run.room;

export function canalMagicBlock(state) {
  return belgoraManaCurfew(state) && insideOuterDungeon(state)?.dungeon.rule.id==='canal'
    ? '보랏빛 통금 중이야. 05시까지 마법을 쓸 수 없어.' : '';
}

export function sporePathErased(state,run,room) {
  const marked=run?.sporePaths?.[room.index];
  return marked!=null && !run.anchors?.[room.index] && marked<calendarDayIndex(state.clock);
}

function noonWait(state,rule) {
  const [start,end]=rule.noon;
  const now=minuteOf(state);
  return now>=start*60 && now<end*60 ? end*60-now : 0;
}

export function glareLookDelay(state,dungeon,run,room) {
  const {goggles}=dungeon.rule;
  const glare=room.glare || Boolean(room.glareRoute && room.glareRoute===run.routes?.[room.index]);
  return goggles && glare && !night(state) && !carriesDungeonTool(state,goggles) ? 20 : 0;
}

const steamInRoom=(room,route)=>room.steam || Boolean(room.steamRoute && room.steamRoute===route);
export const steamObscuresRoom=(run,room)=>steamInRoom(room,run.routes?.[room.index]) && !run.anchors?.[room.index];

export function dungeonEntryStatus(state,dungeon) {
  const window = dungeonTimeWindow(state,dungeon);
  if (window) return {label:window.status,blocked:window.closed ? window.blocked : ''};
  if (dungeon.rule.id === 'lost') {
    const closed = (Math.imul(adventureDay(state.clock)+417,37) >>> 0) % 5 === 0;
    return {label:closed?'오늘은 금줄 날':'오늘은 숲길을 걸을 수 있다',
      blocked:closed?'오늘은 금줄 날이야. 꽃 핀 발자국이 사라질 때까지 이끼못 바깥에서 기다려 줘.':''};
  }
  if (dungeon.rule.id==='shade') return {label:noonWait(state,dungeon.rule) ? '정오 볕 · 14:00 그늘 종' : '그늘 종 · 볕길 통행 가능',blocked:''};
  if (dungeon.rule.id==='smoke') {
    const red=windBlowsIntoKiln(state,dungeon.rule);
    return {label:red ? '붉은 깃발 · 굴 쪽 바람' : '깃발 내려감 · 바깥쪽 바람',
      blocked:red ? '붉은 깃발이 올라 있어. 17시까지 굴 안으로 들어갈 수 없어.' : ''};
  }
  if (dungeon.rule.id==='roots') return {label:reliefOpen(state,dungeon.rule) ? '건기 끝 · 아래 부조 방 열림' : '아래 부조 방 · 5월 26~31일 개방',blocked:''};
  if (dungeon.rule.id==='canal') return {label:belgoraManaCurfew(state) ? '보랏빛 통금 · 손 태엽' : '청록빛 · 00:00에 통금',blocked:''};
  if (dungeon.rule.id === 'heat') return {label:night(state)?'밤 · 볕구멍 열기 없음':'낮 · 볕구멍에 열기가 오른다',blocked:''};
  return null;
}

export function elapsedDungeonClosure(state,dungeon,beforeClock) {
  const elapsed = state.clock.elapsedMinutes - beforeClock.elapsedMinutes;
  if (elapsed <= 0) return null;
  const before = {...state,clock:beforeClock};
  const window = dungeonTimeWindow(before,dungeon);
  if (!window) return null;
  const until = modDay(window.close - minuteOf(before));
  return window.closed || elapsed >= (until || DAY) ? window : null;
}

function routeSeed(key) {
  let seed=2166136261;
  for (const ch of key) seed=Math.imul(seed ^ ch.charCodeAt(0),16777619);
  return seed>>>16;
}

export function leafSide(state,room) {
  return (routeSeed(String(state.id ?? '')+'/forest/'+room) & 1) ? 'left' : 'right';
}

function reliefOpen(state,rule) {
  const {month,dayOfMonth}=worldTime(state);
  return month===rule.reliefMonth && dayOfMonth>=rule.reliefFirstDay;
}

export function predatorRoute(state,dungeon,day=adventureDay(state.clock)) {
  const routes=dungeon.rooms.find(room=>room.birdPost)?.birdRoutes;
  if (!routes?.length) return null;
  return routes[routeSeed(String(state.id ?? '')+'/bird-calls/'+day)%routes.length];
}

export function heardBirdWarning(state,dungeon,room) {
  const day=adventureDay(state.clock);
  const heard=room.birdPost && state.log?.some(row=>row.role==='system' && row.odRoom?.d===dungeon.id &&
    row.odRoom.room===room.index && row.odRoom.act==='listen-birds' && row.odRoom.day===day);
  return heard ? predatorRoute(state,dungeon,day) : null;
}

export const leafSideLabel = side => side === 'left' ? '왼쪽' : '오른쪽';

export function dungeonMoves(state,dungeon,run,link,looked) {
  const {rule} = dungeon;
  const room = dungeon.rooms[link.target];
  const route = link.route ?? (room.kind === 'fork' ? run.routes?.[room.index] : null);
  const base = {key:link.key ?? '',delta:0,minutes:link.minutes ?? dungeon.moveMinutes,route,note:link.note ?? ''};
  if (rule.id === 'heat') {
    return [{...base,delta:!night(state) && (room.sun || route === 'dry') ? 1 : 0}];
  }
  if (rule.id==='steam' && steamInRoom(room,route) && !run.anchors?.[room.index]) return [{...base,delta:room.steamLoad ?? 1}];
  if (rule.id==='roots') {
    const edge=link.from+':'+link.to;
    const cut=run.rootCuts?.includes(edge);
    if (!link.forward && cut) return [{...base,blocked:'뿌리를 벤 뒤 회랑이 기울어 이 통로로는 돌아갈 수 없어.'}];
    if (room.seasonalRelief) {
      const arrival={...state,clock:{...state.clock,elapsedMinutes:state.clock.elapsedMinutes+base.minutes}};
      if (!reliefOpen(state,rule) || !reliefOpen(arrival,rule)) {
        return [{...base,blocked:'아래 부조 방은 물이 낮아지는 5월 26~31일에만 열려.'}];
      }
    }
    if (link.forward && link.rooted) {
      if (cut) return [{...base,minutes:5,note:'이미 기운 통로 · 앞으로만 통과'}];
      return [
        {...base,minutes:15,verb:'뿌리를 돌아 들어간다'},
        {...base,key:[link.key,'cut'].filter(Boolean).join('-'),minutes:5,delta:1,cutRoot:edge,
          verb:'뿌리를 베어 바로 들어간다',note:'이 통로로 돌아오는 길이 막힌다',alert:'돌아오는 길 막힘'},
      ];
    }
  }
  if (link.ice) {
    const known=soundedIce(state,dungeon,link);
    if (!known) return [{...base,iceFail:link.ice==='thin',alert:'두께 미확인'}];
    if (link.ice==='solid') return [{...base,note:'두꺼운 얼음',alert:'두꺼운 얼음'}];
    return [
      {...base,blocked:'얇은 얼음이야. 가장자리 줄로 우회해 줘.'},
      {...base,key:'rope',minutes:20,verb:'가장자리 줄로 우회한다',note:'얇은 얼음을 피해 바깥쪽으로 돈다'},
    ];
  }
  if (rule.id==='damp') {
    if (run.archiveWet && run.room===0) return [{...base,blocked:'젖은 책과 기록을 먼저 말려 줘.'}];
    const wet=move=>({...move,delta:outerDungeonTide(state,dungeon,move.minutes).ebb ? 0 : room.floodLoad ?? 0});
    return room.quietPassage ? [
      wet({...base,minutes:15,verb:'발소리를 낮춰 지나간다'}),
      wet({...base,key:'loud',minutes:5,loud:true,verb:'문과 발판을 밀어 급히 지나간다',alert:'소리 · 일반종이 깸'}),
    ] : [wet(base)];
  }
  if (rule.id==='mana') {
    const erased=sporePathErased(state,run,room);
    return [{...base,delta:link.forward ? room.manaLoad ?? 0 : 0,
      minutes:base.minutes+(erased ? 15 : 0),
      ...(erased ? {note:'포자에 지워진 자취를 더듬는다',alert:'포자에 지워진 길 · +15분'} : {})}];
  }
  if (rule.id==='canal' && link.forward && dungeon.rooms[run.room].clockwork && !run.anchors?.[run.room]) {
    return [{...base,blocked:'태엽 장치가 길을 가리고 있어. 먼저 수문 장치를 열어 줘.'}];
  }
  if (rule.id==='dusk' && link.forward) {
    const warning=heardBirdWarning(state,dungeon,dungeon.rooms[run.room]);
    if (warning) return [link.route===warning.key
      ? {...base,note:'새 울음이 끊긴 맹수 쪽',alert:'새 울음이 끊김'}
      : {...base,note:'새 울음이 이어지는 쪽'}];
  }
  if (rule.id==='water') return [{...base,delta:-1}];
  if (rule.id==='shade' && (room.sun || (room.sunRoute && room.sunRoute===route))) {
    const now=minuteOf(state);
    const start=rule.noon[0]*60;
    const closed=noonWait(state,rule)>0 || (now<start && now+base.minutes>=start);
    return [{...base,blocked:closed ? '협곡 바닥에 볕이 들어 지날 수 없어. 14시 그늘 종을 기다려 줘.' : ''}];
  }
  if (rule.id==='keys') {
    return [{...base,notaryStays:Boolean(link.forward && link.notaryStays),
      note:base.note || '공증인과 두 열쇠를 돌린다',
      verb:link.forward ? '열쇠 둘을 돌려 들어간다' : '열쇠 둘을 돌려 돌아간다',
      blocked:notaryPresent(run) ? '' : '공증인의 열쇠가 이 방에 없어. 공증인을 불러 합류해 줘.'}];
  }
  if (rule.id==='smoke' && room.smokeLoad && (!room.smokeRoute || room.smokeRoute===route)) {
    const protectedByMask=carriesDungeonTool(state,rule.mask);
    const delta=room.smokeLoad+Number(windBlowsIntoKiln(state,rule,base.minutes))-Number(protectedByMask);
    return [{...base,delta,note:[base.note,protectedByMask ? '마스크로 한 칸 감소' : '연기가 드는 길'].filter(Boolean).join(' · ')}];
  }
  if (rule.id === 'light') return [{...base,delta:-1}];
  if (rule.id === 'knot' && link.forward) {
    return [
      {...base,key:[link.key,'tie'].filter(Boolean).join('-'),delta:-1,minutes:15,anchor:true,verb:'매듭을 걸고 내려간다'},
      {...base,key:[link.key,'loose'].filter(Boolean).join('-'),minutes:5,anchor:false,verb:'매듭을 걸지 않고 내려간다'},
    ];
  }
  if (rule.id === 'lost') {
    const known = looked.has(run.room);
    return ['left','right'].map(side => {
      const correct = side === leafSide(state,run.room);
      return {...base,key:side,delta:correct ? 0 : 1,minutes:correct ? dungeon.moveMinutes : dungeon.moveMinutes+30,
        unknown:!known,note:known && correct ? '누운 잎이 가리키는 길' : '',verb:leafSideLabel(side)+' 길로 간다'};
    });
  }
  return [base];
}

export function dungeonRoundChange(state,dungeon,run,room) {
  const id = dungeon.rule.id;
  if (id === 'breath' || id === 'light') return -1;
  if (id === 'heat' && !night(state) && (room.sun || run.routes?.[room.index] === 'dry')) return 1;
  return 0;
}

export function dungeonRecoveryAction(state,dungeon,run,room) {
  const {rule}=dungeon;
  if (rule.id==='mana') {
    if (room.sporeShelter) return {verb:'rest-on-felt',label:'방진 펠트에서 멀미를 가라앉힌다',delta:-3,
      prose:'방진 펠트 안에 앉자 겹쳐 보이던 돌결이 서서히 가라앉는다.'};
    if (carriesDungeonTool(state,rule.coat)) return {verb:'close-lead-coat',label:'납실 안감 외투를 여민다',delta:-2,minutes:10,
      prose:'납실 안감이 목과 손목을 감싸도록 여미고 지맥에서 한 걸음 물러선다.'};
  }
  if (rule.id==='damp' && carriesDungeonTool(state,rule.cedar)) {
    return {verb:'hang-cedar',label:'서고 삼나무 제습 목패를 건다',delta:-2,minutes:10,
      prose:'책과 기록을 삼나무 목패와 함께 펴고, 서가 벽에서 떨어진 마른 자리에 앉는다.'};
  }
  if (rule.id==='water' && room.waterSupply) {
    return {verb:'fill-flask',label:'옛 저장고에서 물통을 채운다',delta:run.max,
      prose:'저장고 눈금 아래로 물병 입구를 내려 물통을 가득 채운다.'};
  }
  if (rule.id==='shade' && room.teaStop) {
    const minutes=noonWait(state,rule);
    if (minutes>0) return {verb:'wait-shade',label:'동굴 찻집에서 그늘 종을 기다린다',delta:0,minutes,
      prose:'동굴 찻집의 돌탁자 그늘에 앉는다. 14시가 되어 종이 울리자 협곡 바닥의 밝은 줄이 거둬진다.',
      receipt:'14시 그늘 종 · 볕길을 다시 지날 수 있다'};
  }
  if (rule.id==='steam' && steamObscuresRoom(run,room)) {
    return {verb:'rig-line',label:'높은 돌고리에 줄을 맨다',delta:-1,anchor:true,
      prose:'김 위의 높은 돌고리에 줄을 매고, 김이 빠지는 바깥 턱까지 줄을 따라 길을 낸다.'};
  }
  if (dungeon.rule.id==='smoke' && room.rest) {
    return {verb:'breathe-on-ledge',label:'바람턱에서 숨을 고른다',delta:-2,
      prose:'바깥바람이 드는 벽틈 가까이 자리 잡고, 연기를 벗어나 숨을 천천히 고른다.'};
  }
  if (dungeon.rule.id === 'heat' && room.rest) {
    return {verb:'cool',label:'물가에서 열기를 식힌다',delta:-2,
      prose:'물가 돌턱에 앉아 젖은 손을 목덜미에 댄다. 서늘한 굴바람이 몸을 식힌다.'};
  }
  if (dungeon.rule.id === 'knot' && room.rest) {
    return {verb:'wind-rope',label:'쉼 선반에서 허리끈을 감는다',delta:2,
      prose:'선반 끝에 앉아 풀어진 허리끈을 감고 걸 수 있는 매듭을 다시 만든다.'};
  }
  if (dungeon.rule.id === 'light') {
    return {verb:'wait-dark',label:'불을 끄고 길빛이 돌아오길 기다린다',delta:2,
      prose:'불을 덮고 물 위를 바라본다. 갈대 끝에서 반딧불이 한 줄씩 다시 모인다.'};
  }
  return null;
}
