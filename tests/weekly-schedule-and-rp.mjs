import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {WORLD_EVENT_ARCHETYPES, WORLD_EVENT_SEASONALS} from '../dist/game/world-event-data.js';
import {WORLD_EVENT_RP, worldEventCompanionNote, worldEventRpDeclaration, worldEventRpHook} from '../dist/game/world-event-rp.js';
import {worldEventsView} from '../dist/game/world-events.js';
import {SCHEDULE_PERIODS, weeklyScheduleModel} from '../dist/game/weekly-schedule.js';
import {weeklyScheduleTabContents} from '../dist/ui/weekly-schedule.js';
import {newsPopupContents} from '../dist/ui/world-events.js';
import {strollPopupContents} from '../dist/ui/stroll.js';
import {scenePopovers, scenePopupTriggers} from '../dist/ui/scene-popovers.js';

function start(extra) {
  return createGame({name: '다온'}, extra);
}

test('every regular and seasonal world event archetype has custom RP hook, quote, and two opposing sides', () => {
  const all = [...WORLD_EVENT_ARCHETYPES, ...WORLD_EVENT_SEASONALS];
  for (const row of all) {
    assert.ok(WORLD_EVENT_RP[row.id], 'missing RP hook for ' + row.id);
    const hook = worldEventRpHook(row);
    assert.ok(hook.quote && hook.quote.length > 8, row.id + ' quote');
    assert.ok(hook.sceneLine && hook.sceneLine.length > 10, row.id + ' sceneLine');
    assert.equal(hook.sides.length, 2, row.id + ' sides');
    assert.ok(hook.sides[0].label && hook.sides[1].label, row.id + ' side labels');
    assert.ok(hook.enterLine && hook.climaxLine, row.id + ' entry lines');
  }
});

test('companion note and RP declarations adapt to travelling companion, location, and mode', () => {
  const state = start({firstMeeting: '차무연', travelTogether: true});
  const card = worldEventsView(state).open[0];
  const note = worldEventCompanionNote(state, card);
  assert.ok(note);
  assert.equal(note.name, '차무연');
  assert.match(note.portrait, /npc-01\.webp/);
  assert.ok(note.line.length > 5);

  const talk = worldEventRpDeclaration(state, card, 'talk');
  assert.match(talk, /차무연/);
  assert.ok(talk.includes(card.title));

  const hereCard = {...card, here: true};
  const enter = worldEventRpDeclaration(state, hereCard, 'enter');
  assert.ok(enter.includes(card.title));

  const climax = worldEventRpDeclaration(state, hereCard, 'climax');
  assert.match(climax, /모은 근거:/);
});

test('weekly schedule (Plan C) builds 7 days x 4 periods with recurring toggle, no avatars in grid chips, and fixed-square detail media', () => {
  const state = start({firstMeeting: '차무연', travelTogether: true});
  // Add a confirmed mail appointment and a scheduled NPC independent activity within 7 days.
  state.field.mail.appointments.push({
    id: 'appt-test-1', with: '차무연', place: 'bellgate', day: 1, slot: '저녁', status: 'confirmed',
  });
  state.career.npcActivities = {
    version: 1,
    scheduled: [{id: 'npc-goal:personal:백해든:1', names: ['백해든'], place: 'redforge', title: '공방 부품 가공', completeAt: state.clock.elapsedMinutes + 180}],
    completed: [],
  };
  const model = weeklyScheduleModel(state);
  assert.equal(model.days.length, 7);
  assert.equal(model.periods.length, 4);
  assert.deepEqual(SCHEDULE_PERIODS.map(p => p.id), ['morning', 'day', 'evening', 'night']);
  assert.ok(model.items.some(item => item.kind === 'schedule'), 'includes discovered bellgate hearth schedule');
  assert.ok(model.items.some(item => item.kind === 'schedule' && item.recurring), 'marks future daily recurring items');
  assert.ok(model.items.some(item => item.kind === 'mail' && item.title.includes('차무연')));
  assert.ok(model.items.some(item => item.kind === 'npc' && item.title.includes('백해든')));

  const html = weeklyScheduleTabContents(state);
  assert.match(html, /data-weekly-schedule/);
  assert.match(html, /data-sched-daily/);
  assert.match(html, /class="wsched-detail-media"/);
  // Timetable cells must NOT contain character face thumbnails (<img> inside .wsched-chip).
  const chips = html.match(/<button type="button" class="wsched-chip[\s\S]*?<\/button>/gu) || [];
  assert.ok(chips.length > 0);
  for (const chip of chips) assert.doesNotMatch(chip, /<img\b/u, 'no thumbnail image inside timetable cell');

  // CSS fixes the schedule detail town image to a 1:1 square.
  const css = readFileSync(new URL('../dist/ui/news.css', import.meta.url), 'utf8');
  assert.match(css, /\.wsched-detail-media\s*\{[^}]*width:96px;[^}]*height:96px;[^}]*aspect-ratio:1 \/ 1;/);
});

test('unified 3-tab popover renders immersive News dossier, weekly ribbon, RP entry buttons, and Street Vista Browse', () => {
  const state = start({firstMeeting: '차무연', travelTogether: true});
  const open = worldEventsView(state).open[0];
  performFieldAction(state, {type: 'wev-accept', id: open.id, role: open.roles[0].id, expectedRevision: state.field.revision});

  const triggers = scenePopupTriggers(state);
  assert.match(triggers, /data-scene-popup="hub"/);
  assert.match(triggers, /소식 · 둘러보기/);

  const popover = scenePopovers(state);
  assert.match(popover, /data-hub-tab="schedule"/);
  assert.match(popover, /data-hub-tab="news"/);
  assert.match(popover, /data-hub-tab="explore"/);

  const newsHtml = newsPopupContents(state);
  assert.match(newsHtml, /news-week-ribbon/);
  assert.match(newsHtml, /news-hero-wax/);
  assert.match(newsHtml, /news-scales/);
  assert.match(newsHtml, /news-pal-img/);
  assert.match(newsHtml, /data-act="news-rp"/);

  // Sweep browse and check atmospheric street vista + cue medals + zone signpost cards
  performFieldAction(state, {type: 'stroll-sweep', id: 'stroll', expectedRevision: state.field.revision});
  const strollHtml = strollPopupContents(state);
  assert.match(strollHtml, /stroll-vista/);
  assert.match(strollHtml, /stroll-atlas-pips/);
  assert.match(strollHtml, /stroll-cue-medal/);
  assert.match(strollHtml, /stroll-way-medal/);
});

test('news.css and stroll.css follow theme variables without hardcoded orange and preserve high contrast on parchment', () => {
  const fixedOrange = /(rgba\((255,110,32|194,80,15|150,64,10|233,185,138),|#FF6E20\b|#FF8A45\b|#FFB07B\b|#C2500F\b|#96400A\b|#8E3506\b|#8A3506\b|#D4560C\b|#E9B98A\b)/i;
  for (const file of ['../dist/ui/news.css', '../dist/ui/stroll.css']) {
    const css = readFileSync(new URL(file, import.meta.url), 'utf8');
    const offenders = css.split('\n').filter(line => fixedOrange.test(line));
    assert.deepEqual(offenders, [], file + ' has hardcoded orange colors');
  }
  const newsCss = readFileSync(new URL('../dist/ui/news.css', import.meta.url), 'utf8');
  assert.match(newsCss, /\.news-card\[open\] \.news-tag \{[^}]*color:var\(--d3-pp-ink2\)/);
  assert.match(newsCss, /\.news-card\[open\] \.news-tag\.is-here \{[^}]*color:var\(--d3-em-ink\)/);
  assert.match(newsCss, /\.news-card\[open\] :is\([^)]*\.money-part[^)]*\) \{ color:var\(--d3-pp-ink\); \}/);
  assert.match(newsCss, /\.news-card\[open\] :is\([^)]*\.money-part \.money-name[^)]*\) \{ color:#4C4032; \}/);
});

test('hub tab badges render numbers only without background boxes, and floor sundials do not flood the weekly calendar', async () => {
  const {discoverSchedules} = await import('../dist/game/event-schedules.js');
  const state = start();
  for (let floor = 81; floor <= 90; floor++) state.visited.push('tower' + floor);
  discoverSchedules(state);

  const model = weeklyScheduleModel(state);
  assert.equal(model.items.some(item => /해시계/.test(item.title)), false, 'floor sundials must not appear in 7-day weekly grid');

  const popover = scenePopovers(state);
  const badges = [...popover.matchAll(/<span class="hub-tab-badge">([^<]*)<\/span>/gu)].map(m => m[1]);
  assert.ok(badges.length > 0);
  for (const text of badges) assert.match(text, /^\d+$/u, 'tab badge must be digits only: ' + text);
  assert.doesNotMatch(popover, /<span class="hub-tab-badge">[^<]*(?:한 바퀴|새 |지금 |참여 |기척 )/);

  const css = readFileSync(new URL('../dist/ui/news.css', import.meta.url), 'utf8');
  assert.match(css, /\.scene-hub-popover \.hub-tab-badge \{[^}]*background:none;/);
  assert.match(css, /\[data-visual-theme="d3"\][^{]*\.hub-tab-badge \{[^}]*background:none;/);
});
