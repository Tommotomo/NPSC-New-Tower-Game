// 둘러보기 팝업 1안 · 세로 목록 (프로젝트 문서 EXPLORE-NEWS-PLAN.md 3.5절, 시안 EN-Explore1).
// 이 파일은 그리기만 한다. 한 바퀴 · 더 깊이는 현장 행동(field-action), 다가가기는 장면 행동(discover)이다.
import {strollSources} from '../game/city-exploration.js';
import {districtById} from '../game/districts.js';
import {streetCueById} from '../game/stroll-data.js';
import {
  approachFor,currentSweep,firstSentence,GRADES,KIND_LABEL,STROLL_DAILY_REWARDS,STROLL_DEEP_MINUTES,STROLL_SWEEP_MINUTES,
  strollMoment,strollReceipts,strollZone,storyBonus,WAY_ORDER,WAYS,withSubject,
} from '../game/stroll.js';
import {sceneActivityContents} from './scene-activities.js';
import {escapeHTML as h,icon} from './shared.js';

const KIND_ICON = {story:'book', hand:'hand', talk:'users', eye:'eye', zone:'location-filled'};
const WAY_ICON = {hand:'hand', eye:'eye', talk:'chat'};
const WEATHER_ICON = {clear:'sun', 'clear-night':'moon', 'partly-cloudy':'cloud', overcast:'cloud', windy:'wind', mist:'mist', rain:'cloud-rain'};

// 받침 없음·ㄹ받침이면 '로', 그 밖에는 '으로'.
function ro(word) {
  const code = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
  const tail = code >= 0 && code <= 11171 ? code % 28 : 0;
  return word + (tail === 0 || tail === 8 ? '로' : '으로');
}
const diamonds = filled => '<span class="stroll-dia" aria-hidden="true">'+[0,1,2].map(i => '<i'+(i < filled ? ' class="f"' : '')+'></i>').join('')+'</span>';
const disabledAttr = on => on ? ' disabled' : '';

function walkButtons(state, sweep, moment, busy) {
  const revision = h(state.field.revision);
  const command = (type, label, sub, {primary = false, disabled = false} = {}) =>
    '<button type="button" class="stroll-walk-btn'+(primary ? ' is-primary' : '')+'" data-act="field-action" data-command="'+type+'" data-id="stroll"'+
    ' data-revision="'+revision+'" data-popover-stay'+disabledAttr(disabled || busy)+'>'+icon('compass')+'<span>'+h(label)+'</span><small>'+h(sub)+'</small></button>';
  if (!sweep) return '<div class="stroll-walk">'+command('stroll-sweep','한 바퀴 돈다',STROLL_SWEEP_MINUTES+'분',{primary:true})+'</div>';
  return '<div class="stroll-walk">'+command('stroll-sweep','한 바퀴 돌았다',moment.until+'부터 다시',{disabled:true})+
    command('stroll-deep','더 깊이 돈다',sweep.deep ? '이 시간대에 이미 돌았다' : STROLL_DEEP_MINUTES+'분 · 한 장 더',{disabled:sweep.deep})+'</div>';
}

function wayButton(state, card, best, way, action, busy, blocked) {
  const result = approachFor(state, {card, best, way});
  const reasons = result.parts.map(part => part.label).join(' · ');
  return '<button type="button" class="stroll-way'+(way === best ? ' is-best' : '')+'" data-act="'+h(action)+'" data-id="'+h(card+'@'+way)+'" data-turn="'+h(state.turn)+'"'+
    disabledAttr(busy || Boolean(blocked))+(blocked ? ' title="'+h(blocked)+'"' : '')+'>'+
    '<span class="stroll-way-name">'+icon(WAY_ICON[way])+h(WAYS[way].label)+'<small>'+h(result.minutes)+'분</small></span>'+
    '<span class="stroll-grade is-'+result.grade+'">'+diamonds(GRADES[result.grade].mark)+h(result.gradeLabel)+'</span>'+
    '<span class="stroll-why">'+h(reasons)+'</span></button>';
}

function rewardsToday(state, zoneId, day) {
  return strollReceipts(state).filter(line => line.stroll.street && line.stroll.zone === zoneId && line.stroll.day === day && line.stroll.xp > 0).length;
}

function cueModel(state, card, sources, zone, moment) {
  if (card.startsWith('zone:')) {
    const district = districtById(card.slice(5));
    const move = sources.moves.find(row => row.entry.district?.id === district?.id && row.entry.district.action === 'enter');
    if (!district || !move) return null;
    return {card, kind:'zone', tag:district.name, see:firstSentence(district.sceneSeed) || district.description, move};
  }
  if (card.startsWith('st:')) {
    const cue = streetCueById.get(card.slice(3));
    if (!cue || cue.zone !== zone.id || strollReceipts(state).some(line => line.cityEvent === 'stroll:'+cue.id+':'+moment.key)) return null;
    return {card, kind:cue.kind, tag:KIND_LABEL[cue.kind], see:cue.see, best:cue.best, cue, when:cue.when};
  }
  const story = sources.stories.find(row => row.id === card);
  if (!story || story.blockKind === 'district' || story.blockKind === 'night') return null;
  return {card, kind:'story', tag:KIND_LABEL.story, see:firstSentence(story.entry.invitation) || story.entry.label, best:story.entry.strollCue.best,
    blocked:story.entry.blocked || '', night:Boolean(story.entry.night)};
}

function cueHTML(state, model, {open, action, busy, sweep, zone, moment}) {
  const flags = [];
  if (model.when || model.night) flags.push('<span class="stroll-flag is-now">'+icon(moment.period === '밤' ? 'moon' : 'sun')+h(moment.period)+'에만</span>');
  if (sweep.pointed?.card === model.card) flags.push('<span class="stroll-flag is-pal"><i aria-hidden="true"></i>'+h(withSubject(sweep.pointed.name))+' 짚었다</span>');
  if (model.cue) {
    const used = rewardsToday(state, zone.id, moment.day);
    flags.push('<span class="stroll-flag">오늘 이 구역 '+h(Math.min(used, STROLL_DAILY_REWARDS))+' / '+STROLL_DAILY_REWARDS+'</span>');
  }
  let body;
  if (model.kind === 'zone') {
    const blocked = model.move.entry.blocked || '';
    body = '<div class="stroll-ways"><button type="button" class="stroll-way is-best is-move" data-act="'+h(action)+'" data-id="'+h(model.move.id)+'" data-turn="'+h(state.turn)+'"'+
      disabledAttr(busy || Boolean(blocked))+(blocked ? ' title="'+h(blocked)+'"' : '')+'><span class="stroll-way-name">'+icon('arrow-up-right')+h(ro(model.tag))+' 들어간다<small>10분</small></span></button></div>';
  } else {
    body = '<div class="stroll-ways">'+WAY_ORDER.map(way => wayButton(state, model.card, model.best, way, action, busy, model.blocked)).join('')+'</div>';
    if (model.blocked) body += '<p class="stroll-blocked">'+h(model.blocked)+'</p>';
    const reward = model.cue
      ? (rewardsToday(state, zone.id, moment.day) >= STROLL_DAILY_REWARDS ? '오늘 이 구역에서 받을 몫은 다 받았다. 다가가도 보상은 없다.'
        : KIND_LABEL[model.kind]+' · 원정 '+(model.kind === 'hand' ? '8~25' : '5~15')+' XP'+(model.kind === 'hand' && model.cue.coins ? ' · 동화 1~5닢' : ''))
      : '이야기 · 원정 60 XP 기준 · 잘 해내면 +'+storyBonus('best')+' · 에두르면 −'+Math.abs(storyBonus('low'));
    body += '<p class="stroll-reward">'+h(reward)+'</p>';
  }
  return '<details class="stroll-cue is-'+model.kind+'" name="stroll-cue" data-stroll-cue="'+h(model.card)+'"'+(open ? ' open' : '')+'>'+
    '<summary><span class="stroll-cue-line"><span class="stroll-kind is-'+model.kind+'">'+icon(KIND_ICON[model.kind])+h(model.tag)+'</span>'+flags.join('')+'</span>'+
    '<span class="stroll-see">'+h(model.see)+'</span></summary><div class="stroll-cue-body">'+body+'</div></details>';
}

function fixedHTML(state, row, action, busy) {
  const entry = row.entry;
  const note = firstSentence(entry.invitation) || '';
  let target = row.id, label = '다가간다', blocked = entry.blocked || '';
  if (row.story && row.blockKind === 'district' && row.go) {
    const district = districtById(row.go.replace(/^district:/u, ''));
    target = row.go; label = ro(district?.name || '그 구역')+' · 10분'; blocked = '';
  } else if (row.story && !blocked) {
    const result = approachFor(state, {card:row.id, best:entry.strollCue.best});
    label = result.wayLabel+' · '+result.gradeLabel;
  }
  return '<button type="button" class="stroll-lane" data-act="'+h(action)+'" data-id="'+h(target)+'" data-turn="'+h(state.turn)+'"'+
    disabledAttr(busy || Boolean(blocked))+(blocked ? ' title="'+h(blocked)+'"' : '')+'>'+icon(row.story ? 'book' : 'pin')+
    '<span class="stroll-lane-text"><span>'+h(entry.label)+'</span>'+(note ? '<small>'+h(note)+'</small>' : '')+(blocked ? '<small class="stroll-blocked">'+h(blocked)+'</small>' : '')+'</span>'+
    '<span class="stroll-lane-go">'+h(label)+'</span></button>';
}

function zonesHTML(state, sources, action, busy) {
  if (!sources.moves.length) return '';
  return '<nav class="stroll-zones" aria-label="구역 이동"><span>구역 이동</span>'+sources.moves.map(({id, entry}) => {
    const district = entry.district?.action === 'enter' ? districtById(entry.district.id) : null;
    const name = district ? district.name : '어귀로';
    return '<button type="button" data-act="'+h(action)+'" data-id="'+h(id)+'" data-turn="'+h(state.turn)+'"'+disabledAttr(busy || Boolean(entry.blocked))+
      (entry.blocked ? ' title="'+h(entry.blocked)+'"' : '')+'>'+h(name)+'</button>';
  }).join('')+'<small>각 10분</small></nav>';
}

export function strollPopupContents(state, action = 'discover-city') {
  const zone = strollZone(state);
  if (!zone || !state.clock) return sceneActivityContents(state, action);
  const busy = Boolean(state.pendingReply);
  const source = busy ? {...state, pendingReply:undefined} : state;
  const sources = strollSources(source);
  const moment = strollMoment(state);
  const sweep = currentSweep(state);
  const weather = moment.weather;
  const status = '<p class="stroll-status"><span class="stroll-where">'+h(zone.name)+'</span><span class="stroll-when">'+icon(WEATHER_ICON[weather.id] || 'sun')+h(moment.period+' · '+weather.label)+'</span>'+
    (sweep ? '<span class="stroll-until">'+h(moment.until)+'까지 그대로</span>' : '')+'</p>';
  const parts = [status, walkButtons(state, sweep, moment, busy)];
  if (sources.fixed.length) {
    parts.push('<section class="stroll-group" aria-label="이어지는 일"><h3 class="stroll-hd">이어지는 일</h3>'+
      sources.fixed.map(row => fixedHTML(source, row, action, busy)).join('')+'</section>');
  }
  const nightOnly = sources.stories.some(row => row.blockKind === 'night');
  if (!sweep) {
    parts.push('<div class="stroll-empty">'+icon('compass')+'<p>한 바퀴 돌면 눈에 띄는 것이 생긴다.</p><small>같은 시간대에는 다시 돌아도 거리가 같다. 시간대와 날씨가 바뀌면 보이는 것도 바뀐다.</small></div>');
  } else {
    const models = sweep.cards.map(card => cueModel(source, card, sources, zone, moment)).filter(Boolean);
    const openCard = models.find(model => model.card === sweep.pointed?.card)?.card ?? models[0]?.card;
    parts.push('<section class="stroll-group" aria-label="지금 눈에 띄는 것"><h3 class="stroll-hd">지금 눈에 띄는 것<span class="stroll-count">'+h(models.length)+'</span></h3>'+
      (models.length ? models.map(model => cueHTML(source, model, {open:model.card === openCard, action, busy, sweep, zone, moment})).join('')
        : '<p class="stroll-empty-line">이번 시간대에 눈에 띈 것은 다 둘러봤다. '+h(moment.until)+'부터 거리가 바뀐다.</p>')+'</section>');
  }
  if (nightOnly && moment.period !== '밤') parts.push('<p class="stroll-hint">'+icon('moon')+'밤에 다시 오면 다른 것이 보일 것 같다.</p>');
  if (sources.others.length) {
    parts.push('<section class="stroll-group" aria-label="곁에서 할 수 있는 일"><h3 class="stroll-hd">곁에서 할 수 있는 일</h3><div class="stroll-others">'+
      sources.others.map(({id, entry}) => '<button type="button" data-act="'+h(action)+'" data-id="'+h(id)+'" data-turn="'+h(state.turn)+'"'+
        disabledAttr(busy || Boolean(entry.blocked))+(entry.blocked ? ' title="'+h(entry.blocked)+'"' : '')+'>'+h(entry.label)+'</button>').join('')+'</div></section>');
  }
  parts.push(zonesHTML(state, sources, action, busy));
  return '<div class="stroll" data-stroll="'+h(zone.id)+'">'+parts.join('')+'</div>';
}
