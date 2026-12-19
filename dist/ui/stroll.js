// 통합 팝업 ③ 「둘러보기」 탭 · 거리 비스타 헤더 + 시각적 기척 보드.
// 이 파일은 그리기만 한다. 한 바퀴 · 더 깊이는 현장 행동(field-action), 다가가기는 장면 행동(discover)이다.
import {placeById} from '../game/data.js';
import {strollSources} from '../game/city-exploration.js';
import {districtById, sceneArtFor} from '../game/districts.js';
import {streetCueById} from '../game/stroll-data.js';
import {hiddenCueById} from '../game/stroll-hidden-data.js';
import {
  approachFor, cardBest, currentSweep, extrasFor, firstSentence, GRADES, HIDDEN_XP, KIND_LABEL, pointLine, rewardsUsedToday, STROLL_DAILY_REWARDS, STROLL_DEEP_MINUTES, STROLL_SWEEP_MINUTES,
  strollMoment, strollReceipts, strollZone, storyBonus, waysFor, WAYS, withSubject,
} from '../game/stroll.js';
import {RUMORS_TO_FORESEE, worldAftermathCuesHere, worldEventCuesHere, worldRumorCuesHere} from '../game/world-events.js';
import {placeThumbFor} from '../game/world-event-rp.js';
import {localNpcPortrait, NPC_PORTRAITS} from '../game/portraits.js';
import {townAtlas, townStanding} from '../game/town-standing.js';
import {standingMarks} from './world-events.js';
import {sceneActivityContents} from './scene-activities.js';
import {dsMeter, escapeHTML as h, icon} from './shared.js';

const KIND_ICON = {story: 'book', hand: 'hand', talk: 'users', eye: 'eye', zone: 'location-filled', hidden: 'star', rumor: 'bell', after: 'repeat', event: 'bell'};
const WAY_ICON = {hand: 'hand', eye: 'eye', talk: 'chat', give: 'gift'};
const WEATHER_ICON = {clear: 'sun', 'clear-night': 'moon', 'partly-cloudy': 'cloud', overcast: 'cloud', windy: 'wind', mist: 'mist', rain: 'cloud-rain', shower: 'cloud-rain', snow: 'cloud-snow', 'heavy-snow': 'cloud-snow'};
const PERIOD_CLASS = {'아침': 'is-morning', '낮': 'is-day', '저녁': 'is-evening', '밤': 'is-night'};

// 받침 없음·ㄹ받침이면 '로', 그 밖에는 '으로'.
function ro(word) {
  const code = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
  const tail = code >= 0 && code <= 11171 ? code % 28 : 0;
  return word + (tail === 0 || tail === 8 ? '로' : '으로');
}
const diamonds = filled => '<span class="stroll-dia" aria-hidden="true">' + [0, 1, 2].map(i => '<i' + (i < filled ? ' class="f"' : '') + '></i>').join('') + '</span>';
const disabledAttr = on => on ? ' disabled' : '';

function portraitFor(name) {
  const src = NPC_PORTRAITS[name];
  return src ? (localNpcPortrait(src, {size: 's'}) || src) : '';
}

function vistaHeaderHTML(state, {zone, moment, standing, atlasZone, sweep, busy}) {
  const here = placeById[state.place] || placeById[zone.town];
  const art = sceneArtFor(state, here) || placeThumbFor(zone.town);
  const weather = moment.weather;
  const todClass = PERIOD_CLASS[moment.period] || 'is-day';
  const nextStep = standing.next
    ? '다음 「' + standing.next.label + '」까지 한 일 ' + standing.next.left + (standing.next.newsLeft ? ' · 소식 결말 ' + standing.next.newsLeft : '') + ' · ' + standing.next.gift
    : '이 마을의 동네 사람이다';
  const atlasBar = atlasZone
    ? '<span class="stroll-vista-atlas' + (atlasZone.complete ? ' is-done' : '') + '" title="이 구역 도감 · 칸을 다 채우면 구역 기념물과 30 XP">' +
        '<span>도감 ' + h(atlasZone.seen) + ' / ' + h(atlasZone.total) + '</span>' +
        // v2.5 C7: 칸이 10보다 많은 구역도 비율대로 켜지게 DS 눈금 막대(옛 점은 앞 10칸만 셌다).
        dsMeter({value: atlasZone.seen, max: atlasZone.total, cells: Math.min(10, atlasZone.total), decorative: true, thin: true, className: 'stroll-atlas-meter'}) +
      '</span>'
    : '';
  const revision = h(state.field.revision);
  const cmd = (type, label, sub, {primary = false, disabled = false} = {}) =>
    '<button type="button" class="ds-btn ' + (primary ? 'ds-btn--primary is-primary' : 'ds-btn--secondary') + ' ds-btn--sm stroll-walk-btn" data-act="field-action" data-command="' + type + '" data-id="stroll"' +
    ' data-revision="' + revision + '" data-popover-stay' + disabledAttr(disabled || busy) + '>' + icon('compass') + '<span>' + h(label) + '</span><small>' + h(sub) + '</small></button>';
  const walkControls = !sweep
    ? '<div class="ds-btn-group stroll-walk" data-layout="hug">' + cmd('stroll-sweep', '한 바퀴 돈다', STROLL_SWEEP_MINUTES + '분', {primary: true}) + '</div>'
    : '<div class="ds-btn-group stroll-walk" data-layout="hug">' + cmd('stroll-sweep', '한 바퀴 돌았다', moment.until + '부터 다시', {disabled: true}) +
      cmd('stroll-deep', '더 깊이 돈다', sweep.deep ? '이미 돌았다' : STROLL_DEEP_MINUTES + '분 · 한 장 더', {primary: !sweep.deep, disabled: sweep.deep}) + '</div>';

  return '<section class="stroll-vista ' + todClass + '" aria-label="현재 구역 전경">' +
    '<img class="stroll-vista-img" src="' + h(art) + '" alt="' + h(zone.name) + '" loading="lazy">' +
    '<div class="stroll-vista-scrim" aria-hidden="true"></div>' +
    '<div class="stroll-vista-top">' +
      '<span class="ds-badge ds-badge--status stroll-vista-pill">' + icon(WEATHER_ICON[weather.id] || 'sun') + h(moment.period + ' · ' + weather.label) + (sweep ? ' · ' + h(moment.until) + '까지' : '') + '</span>' +
      atlasBar +
    '</div>' +
    '<div class="stroll-vista-bottom">' +
      '<div class="stroll-vista-id">' +
        '<span class="stroll-standing" title="' + h(nextStep) + '">' + standingMarks(standing.level) + h(standing.label) + '</span>' +
        '<strong class="stroll-where">' + h(zone.name) + '</strong>' +
      '</div>' +
      walkControls +
    '</div>' +
  '</section>';
}

function wayButton(state, card, best, way, action, busy, blocked, extras = []) {
  const result = approachFor(state, {card, best, way, extras});
  const chips = result.parts.map(part => '<span class="stroll-chip">' + h(part.label) + '</span>').join('');
  return '<button type="button" class="stroll-way' + (way === best ? ' is-best' : '') + '" data-act="' + h(action) + '" data-id="' + h(card + '@' + way) + '" data-turn="' + h(state.turn) + '"' +
    disabledAttr(busy || Boolean(blocked)) + (blocked ? ' title="' + h(blocked) + '"' : '') + '>' +
    '<span class="stroll-way-medal" aria-hidden="true">' + icon(WAY_ICON[way]) + '</span>' +
    '<span class="stroll-way-main">' +
      '<span class="stroll-way-top"><span class="stroll-way-name">' + h(WAYS[way].label) + '<small>' + h(result.minutes) + '분' + (way === best ? ' · 추천' : '') + '</small></span>' +
      '<span class="stroll-grade is-' + result.grade + '">' + diamonds(GRADES[result.grade].mark) + h(result.gradeLabel) + '</span></span>' +
      '<span class="stroll-why">' + chips + '</span>' +
    '</span></button>';
}

const rewardsToday = rewardsUsedToday;

function cueModel(state, card, sources, zone, moment) {
  if (card.startsWith('zone:')) {
    const district = districtById(card.slice(5));
    const move = sources.moves.find(row => row.entry.district?.id === district?.id && row.entry.district.action === 'enter');
    if (!district || !move) return null;
    return {card, kind: 'zone', tag: district.name, see: firstSentence(district.sceneSeed) || district.description, move};
  }
  if (card.startsWith('st:')) {
    const cue = streetCueById.get(card.slice(3));
    if (!cue || cue.zone !== zone.id || strollReceipts(state).some(line => line.cityEvent === 'stroll:' + cue.id + ':' + moment.key)) return null;
    return {card, kind: cue.kind, tag: KIND_LABEL[cue.kind], see: cue.see, best: cue.best, cue, when: cue.when};
  }
  if (card.startsWith('hd:')) {
    const cue = hiddenCueById.get(card.slice(3));
    if (!cue || cue.zone !== zone.id || strollReceipts(state).some(line => line.stroll.card === card)) return null;
    return {card, kind: 'hidden', tag: KIND_LABEL.hidden, see: cue.see, best: cue.best, meta: {type: 'hidden'}};
  }
  if (card.startsWith('ru:')) {
    const rumor = worldRumorCuesHere(state).find(row => row.card === card);
    if (!rumor || strollReceipts(state).some(line => line.cityEvent === 'stroll:ru:' + rumor.eventId + ':' + moment.key)) return null;
    return {card, kind: 'rumor', tag: KIND_LABEL.rumor + ' · 「' + rumor.title + '」', see: rumor.see, best: 'talk', rumor, meta: {type: 'rumor'}};
  }
  if (card.startsWith('af:')) {
    const after = worldAftermathCuesHere(state).find(row => row.card === card);
    if (!after || strollReceipts(state).some(line => line.cityEvent === 'stroll:af:' + after.eventId + ':' + moment.key)) return null;
    return {card, kind: 'after', tag: KIND_LABEL.after + ' · 「' + after.title + '」', see: after.cue.see, best: after.cue.best, after, meta: {type: 'after'}};
  }
  const story = sources.stories.find(row => row.id === card);
  if (!story || story.blockKind === 'district' || story.blockKind === 'night') return null;
  return {
    card, kind: 'story', tag: KIND_LABEL.story, see: firstSentence(story.entry.invitation) || story.entry.label, best: story.entry.strollCue.best,
    blocked: story.entry.blocked || '', night: Boolean(story.entry.night),
  };
}

function cueHTML(state, model, {open, action, busy, sweep, zone, moment, sources}) {
  const flags = [];
  if (model.when || model.night) flags.push('<span class="stroll-flag is-now">' + icon(moment.period === '밤' ? 'moon' : 'sun') + h(moment.period) + '에만</span>');
  if (sweep.pointed?.card === model.card) {
    const palPortrait = portraitFor(sweep.pointed.name);
    flags.push('<span class="stroll-flag is-pal" title="' + h(pointLine(sweep.pointed.name, cardBest(state, model.card, sources) || model.best)) + '">' +
      (palPortrait ? '<img class="stroll-pal-av" src="' + h(palPortrait) + '" alt="" aria-hidden="true">' : '<i aria-hidden="true"></i>') +
      h(withSubject(sweep.pointed.name)) + ' 짚었다</span>');
  }
  if (model.kind === 'rumor') {
    const got = Math.min(RUMORS_TO_FORESEE, model.rumor.rumors);
    flags.push('<span class="stroll-flag is-rumor">조각 <span class="stroll-dots" aria-hidden="true">' +
      Array.from({length: RUMORS_TO_FORESEE}, (_, i) => '<i' + (i < got ? ' class="f"' : '') + '></i>').join('') + '</span> ' + h(got) + '/' + RUMORS_TO_FORESEE + '</span>');
  }
  if (model.cue || model.kind === 'after') {
    const used = rewardsToday(state, zone.id, moment.day);
    flags.push('<span class="stroll-flag">오늘 이 구역 ' + h(Math.min(used, STROLL_DAILY_REWARDS)) + ' / ' + STROLL_DAILY_REWARDS + '</span>');
  }
  let body;
  if (model.kind === 'zone') {
    const blocked = model.move.entry.blocked || '';
    body = '<div class="stroll-ways"><button type="button" class="stroll-way is-best is-move" data-act="' + h(action) + '" data-id="' + h(model.move.id) + '" data-turn="' + h(state.turn) + '"' +
      disabledAttr(busy || Boolean(blocked)) + (blocked ? ' title="' + h(blocked) + '"' : '') + '>' +
      '<span class="stroll-way-medal" aria-hidden="true">' + icon('arrow-up-right') + '</span>' +
      '<span class="stroll-way-main"><span class="stroll-way-name">' + h(ro(model.tag)) + ' 들어간다<small>10분</small></span></span></button></div>';
  } else {
    body = '<div class="stroll-ways">' + waysFor(model.meta || model).map(way => wayButton(state, model.card, model.best, way, action, busy, model.blocked, model.extras || [])).join('') + '</div>';
    if (model.blocked) body += '<p class="stroll-blocked">' + h(model.blocked) + '</p>';
    const capped = rewardsToday(state, zone.id, moment.day) >= STROLL_DAILY_REWARDS;
    const streetKind = model.kind === 'after' ? model.after.cue.kind : model.kind;
    const reward = model.kind === 'hidden' ? '숨은 곳 · 한 번뿐 · 원정 ' + HIDDEN_XP.low + '~' + HIDDEN_XP.best + ' XP'
      : model.kind === 'rumor' ? '소문 조각 1 (잘 해내면 2) · 지금 ' + Math.min(RUMORS_TO_FORESEE, model.rumor.rumors) + ' / ' + RUMORS_TO_FORESEE + (model.rumor.upcoming ? ' · 내일 종이 울릴 일이다' : '')
      : model.kind === 'event' ? '근거 ' + model.evidenceLabel + ' 1 (잘 해내면 2) · 원정 +25 XP' + (model.item ? ' · ' + model.itemName + ' 1개를 건넨다' : '')
      : model.cue || model.kind === 'after'
        ? (capped ? '오늘 이 구역에서 받을 몫은 다 받았다. 다가가도 보상은 없다.'
          : (model.kind === 'after' ? '여파 · ' : '') + KIND_LABEL[streetKind] + ' · 원정 ' + (streetKind === 'hand' ? '8~25' : '5~15') + ' XP' + (streetKind === 'hand' && (model.cue?.coins ?? true) ? ' · 동 1~5' : ''))
      : '이야기 · 원정 60 XP 기준 · 잘 해내면 +' + storyBonus('best') + ' · 에두르면 −' + Math.abs(storyBonus('low'));
    body += '<p class="stroll-reward">' + h(reward) + '</p>';
  }
  return '<details class="stroll-cue is-' + model.kind + '" name="stroll-cue" data-stroll-cue="' + h(model.card) + '"' + (open ? ' open' : '') + '>' +
    '<summary><span class="stroll-cue-medal is-' + model.kind + '" aria-hidden="true">' + icon(KIND_ICON[model.kind]) + '</span>' +
    '<span class="stroll-cue-head"><span class="stroll-cue-line"><span class="stroll-kind is-' + model.kind + '">' + h(model.tag) + '</span>' + flags.join('') + '</span>' +
    '<span class="stroll-see">' + h(model.see) + '</span></span></summary><div class="stroll-cue-body">' + body + '</div></details>';
}

function fixedHTML(state, row, action, busy) {
  const entry = row.entry;
  const note = firstSentence(entry.invitation) || '';
  let target = row.id, label = '다가간다', blocked = entry.blocked || '';
  if (row.story && row.blockKind === 'district' && row.go) {
    const district = districtById(row.go.replace(/^district:/u, ''));
    target = row.go; label = ro(district?.name || '그 구역') + ' · 10분'; blocked = '';
  } else if (row.story && !blocked) {
    const result = approachFor(state, {card: row.id, best: entry.strollCue.best});
    label = result.wayLabel + ' · ' + result.gradeLabel;
  }
  return '<button type="button" class="stroll-lane" data-act="' + h(action) + '" data-id="' + h(target) + '" data-turn="' + h(state.turn) + '"' +
    disabledAttr(busy || Boolean(blocked)) + (blocked ? ' title="' + h(blocked) + '"' : '') + '>' + icon(row.story ? 'book' : 'pin') +
    '<span class="stroll-lane-text"><span>' + h(entry.label) + '</span>' + (note ? '<small>' + h(note) + '</small>' : '') + (blocked ? '<small class="stroll-blocked">' + h(blocked) + '</small>' : '') + '</span>' +
    '<span class="stroll-lane-go">' + h(label) + '</span></button>';
}

function zonesHTML(state, sources, action, busy) {
  if (!sources.moves.length) return '';
  return '<nav class="stroll-zones" aria-label="구역 이동"><div class="stroll-zones-hd"><span>구역 이동</span><small>각 10분</small></div><div class="stroll-zones-grid">' +
    sources.moves.map(({id, entry}) => {
      const district = entry.district?.action === 'enter' ? districtById(entry.district.id) : null;
      const name = district ? district.name : '어귀로';
      return '<button type="button" class="stroll-zone-card" data-act="' + h(action) + '" data-id="' + h(id) + '" data-turn="' + h(state.turn) + '"' + disabledAttr(busy || Boolean(entry.blocked)) +
        (entry.blocked ? ' title="' + h(entry.blocked) + '"' : '') + '><span>' + icon('location-filled') + h(name) + '</span>' + icon('chevron-right') + '</button>';
    }).join('') + '</div></nav>';
}

// 사건 기척: 참여 중인 소식의 근거 길. 뽑지 않고 한 바퀴 돈 뒤에 늘 보인다. 소식 탭과 곧장 왕복한다.
function eventGroupHTML(state, cues, {sweep, action, busy, moment}) {
  const titles = [...new Set(cues.map(cue => cue.title))];
  const firstEventId = cues[0]?.eventId || '';
  const jumpBtn = firstEventId ? '<button type="button" class="stroll-jump-news" data-jump-tab="news" data-today-goto="' + h(firstEventId) + '">소식 카드 보기 →</button>' : '';
  const thumb = placeThumbFor(state.place);
  if (!sweep) {
    return '<section class="stroll-group is-event" aria-label="사건 기척"><div class="stroll-hd-row"><h3 class="stroll-hd">사건 기척</h3>' + jumpBtn + '</div>' +
      '<div class="stroll-event-teaser"><img src="' + h(thumb) + '" alt="" aria-hidden="true"><p>' + icon('bell') +
      '「' + h(titles.join('」 「')) + '」의 근거가 이 근처에 있다. 한 바퀴 돌면 눈에 띈다.</p></div></section>';
  }
  const rows = cues.map((cue, idx) => {
    const route = cue.route;
    const meta = {type: 'event', best: route.way, roleFit: cue.roleFit};
    const extras = extrasFor(meta);
    const blocked = !cue.view.timeOk ? cue.view.when.join(' · ') + '에만 볼 수 있다.' : route.item && !cue.view.have ? cue.view.itemName + '이(가) 가방에 없다.' : '';
    const flags = '<span class="stroll-flag is-event">' + h(cue.view.kindLabel) + '</span>' + (cue.roleFit ? '<span class="stroll-flag is-pal"><i aria-hidden="true"></i>역할이 맞음</span>' : '') +
      (route.when ? '<span class="stroll-flag is-now">' + icon(moment.period === '밤' ? 'moon' : 'sun') + h(route.when.join(' · ')) + '에만</span>' : '');
    const body = '<div class="stroll-ways">' + (route.way === 'give' ? ['give'] : ['hand', 'eye', 'talk']).map(way =>
      wayButton(state, cue.card, route.way, way, action, busy, blocked, extras)).join('') + '</div>' +
      (blocked ? '<p class="stroll-blocked">' + h(blocked) + '</p>' : '') +
      '<p class="stroll-reward">근거 ' + h(cue.view.kindLabel) + ' 1 (잘 해내면 2) · 원정 +25 XP' + (route.item ? ' · ' + h(cue.view.itemName) + ' 1개를 건넨다 (가방 ' + h(cue.view.have) + ')' : '') + '</p>';
    return '<details class="stroll-cue is-event" name="stroll-cue" data-stroll-cue="' + h(cue.card) + '"' + (idx === 0 ? ' open' : '') + '>' +
      '<summary><span class="stroll-cue-medal is-event" aria-hidden="true">' + icon('bell') + '</span>' +
      '<span class="stroll-cue-head"><span class="stroll-cue-line"><span class="stroll-kind is-event">' + h(cue.title) + '</span>' + flags + '</span>' +
      '<span class="stroll-see">' + h(route.see) + '</span></span></summary><div class="stroll-cue-body">' + body + '</div></details>';
  }).join('');
  return '<section class="stroll-group is-event" aria-label="사건 기척"><div class="stroll-hd-row"><h3 class="stroll-hd">사건 기척<span class="stroll-count">' + h(cues.length) + '</span></h3>' + jumpBtn + '</div>' + rows + '</section>';
}

function nonTownFallbackHTML(state, action) {
  const place = placeById[state.place];
  const art = place?.art || '';
  const banner = art
    ? '<div class="stroll-fallback-banner"><img src="' + h(art) + '" alt="' + h(place?.name || '') + '" loading="lazy"><div class="stroll-fallback-scrim" aria-hidden="true"></div><div class="stroll-fallback-title"><small>' + h(place?.region || '현장 활동') + '</small><strong>' + h(place?.name || '현재 장소') + '</strong></div></div>'
    : '';
  return '<div class="stroll is-fallback">' + banner + sceneActivityContents(state, action) + '</div>';
}

export function strollPopupContents(state, action = 'discover-city') {
  const zone = strollZone(state);
  if (!zone || !state.clock) return nonTownFallbackHTML(state, action);
  const busy = Boolean(state.pendingReply);
  const source = busy ? {...state, pendingReply: undefined} : state;
  const sources = strollSources(source);
  const moment = strollMoment(state);
  const sweep = currentSweep(state);
  const standing = townStanding(state, zone.town);
  const atlasZone = townAtlas(state, zone.town).find(row => row.id === zone.id);

  const parts = [vistaHeaderHTML(state, {zone, moment, standing, atlasZone, sweep, busy})];
  const evidence = worldEventCuesHere(source);
  if (evidence.length) parts.push(eventGroupHTML(source, evidence, {sweep, action, busy, moment}));
  if (sources.fixed.length) {
    parts.push('<section class="stroll-group" aria-label="이어지는 일"><h3 class="stroll-hd">이어지는 일</h3>' +
      sources.fixed.map(row => fixedHTML(source, row, action, busy)).join('') + '</section>');
  }
  const nightOnly = sources.stories.some(row => row.blockKind === 'night');
  if (!sweep) {
    parts.push('<div class="ds-empty ds-empty--compact stroll-empty">' + icon('compass') + '<p>한 바퀴 돌면 눈에 띄는 것이 생긴다.</p><small>같은 시간대에는 다시 돌아도 거리가 같다. 시간대와 날씨가 바뀌면 보이는 것도 바뀐다.</small></div>');
  } else {
    const models = sweep.cards.map(card => cueModel(source, card, sources, zone, moment)).filter(Boolean);
    const openCard = evidence.length ? null : (models.find(model => model.card === sweep.pointed?.card)?.card ?? models[0]?.card);
    parts.push('<section class="stroll-group" aria-label="지금 눈에 띄는 것"><h3 class="stroll-hd">지금 눈에 띄는 것<span class="stroll-count">' + h(models.length) + '</span></h3>' +
      (models.length ? models.map(model => cueHTML(source, model, {open: model.card === openCard, action, busy, sweep, zone, moment, sources})).join('')
        : '<p class="ds-empty ds-empty--inline stroll-empty-line">이번 시간대에 눈에 띈 것은 다 둘러봤다. ' + h(moment.until) + '부터 거리가 바뀐다.</p>') + '</section>');
  }
  if (nightOnly && moment.period !== '밤') parts.push('<p class="stroll-hint">' + icon('moon') + '밤에 다시 오면 다른 것이 보일 것 같다.</p>');
  if (sources.others.length) {
    parts.push('<section class="stroll-group" aria-label="곁에서 할 수 있는 일"><h3 class="stroll-hd">곁에서 할 수 있는 일</h3><div class="stroll-others">' +
      sources.others.map(({id, entry}) => '<button type="button" data-act="' + h(action) + '" data-id="' + h(id) + '" data-turn="' + h(state.turn) + '"' +
        disabledAttr(busy || Boolean(entry.blocked)) + (entry.blocked ? ' title="' + h(entry.blocked) + '"' : '') + '>' + h(entry.label) + '</button>').join('') + '</div></section>');
  }
  parts.push(zonesHTML(state, sources, action, busy));
  return '<div class="stroll" data-stroll="' + h(zone.id) + '">' + parts.join('') + '</div>';
}
