// 멍냥이 방 A안 UI(시안 pet-room-ui-mockup.html) 구조 검증.
// 5열 탭 바 · 상태 띠(놀기) · 좌측 맵+가로형 보유 카드 · 우측 다크 상세 카드+관리 팝오버 · 서브 탭 3개.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {initialCats, rehomeAnimal, startAnimalBreeding, catRoster, feedAllNestCats, nestFeedAllState, DRIED_ANCHOVY, DRIED_JERKY} from '../dist/game/cats.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {NEST_ROOMS, pickNestTarget, planNestPath, syncPageCat} from '../dist/ui/cats.js';

const DAY = 24 * 60;
const count = (html, pattern) => (html.match(pattern) || []).length;

function fixture(ids = ['cheese', 'mackerel', 'calico', 'coal', 'bori', 'dubu']) {
  const state = createGame({name:'멍냥이 방 검수', sheet:{level:'1'}});
  state.id = 'pet-room-ui-test-slot';
  state.place = 'tower0';
  const floors = Array.from({length:11}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:10, exploredFloors:floors,
    clearedFloors:floors, observedFloors:floors.slice(1), hornObserved:true, cats:initialCats(state.id)});
  state.tower.cats.owned = ids.map(id => ({id, points:15, fedDay:null, firsts:[], minutes:0}));
  state.tower.cats.active = {id:'cheese', since:0};
  state.clock = {...state.clock, elapsedMinutes:10 * DAY};
  validateRecord(state);
  return state;
}

test('the backyard keeps its tab bar and the pet room keeps the parts the map-preserving patch swaps', () => {
  const state = fixture();
  for (const tab of ['cats', 'dogs']) {
    const html = backyardWindowView(state, {tab});
    assert.ok(count(html, /class="yard-tab" role="tab"/gu) >= 5);
    for (const part of ['class="yard-tabs"', 'class="ds-status-bar yard-status yard-pet-status"', 'class="yard-roster yard-pet-roster"',
      'class="yard-pet-left"', 'class="yard-pet-right"', 'class="yard-pane is-pet-layout"']) assert.ok(html.includes(part), tab + ' ' + part);
    assert.match(html, new RegExp(`class="cat-window yard-room" data-species="${tab === 'dogs' ? 'dog' : 'cat'}"`, 'u'));
    assert.match(html, new RegExp(`class="cat-nest" data-species="${tab === 'dogs' ? 'dog' : 'cat'}"`, 'u'));
  }
});

test('the status strip shows the companion, both snack counts, the buy button and the play button', () => {
  const state = fixture();
  state.items = {...state.items, 'item.lab.dish.cat-biscuit':2};
  const html = backyardWindowView(state, {tab:'cats'});
  const strip = html.slice(html.indexOf('yard-pet-status'), html.indexOf('yard-pane is-pet-layout'));
  assert.match(strip, /동행 중<\/span><b>치즈<\/b>/u);
  assert.match(strip, /수제 간식 <b data-empty="false">2<\/b>/u);
  assert.match(strip, /data-act="discover-city" data-id="tower0-cat-buy"/u);
  assert.match(strip, /data-act="cat-nest-play"/u);
  assert.match(strip, /연탄과 놀기 · 정 \+\d/u, 'the charm-family room animal plays with the companion');
  const noCharm = backyardWindowView(fixture(['cheese', 'mackerel']), {tab:'cats'});
  assert.match(noCharm, /data-act="cat-nest-play" disabled/u, 'without a charm animal the play button stays visible but disabled');
});

test('the selected animal uses the unified DS parchment card, and rename, rehome and release sit behind the manage popover', () => {
  const state = fixture();
  const closed = backyardWindowView(state, {tab:'cats', selected:'mackerel'});
  assert.ok(closed.includes('class="ds-card yard-entity-card yard-pet-hero"'));
  assert.match(closed, /class="[^"]*yard-pet-face">.*?<span class="ds-badge ds-badge--status yard-pet-badge" data-kind="nest">둥지<\/span>/su);
  assert.match(closed, /<span class="ds-metric__value dossier-mono">\d+ \/ 50<\/span>/u);
  assert.equal(count(closed, /class="ds-metric yard-entity-metric yard-pet-bond"/gu), 1);
  assert.match(closed, /data-act="cat-more" data-id="menu" aria-haspopup="menu" aria-expanded="false"/u);
  assert.ok(!closed.includes('yard-pet-menu'));
  assert.ok(!closed.includes('data-act="cat-release"') && !closed.includes('data-cat-rename'));

  const open = backyardWindowView(state, {tab:'cats', selected:'mackerel', more:'menu'});
  assert.match(open, /aria-expanded="true"/u);
  for (const id of ['rename', 'rehome', 'release']) assert.match(open, new RegExp(`role="menuitem"[^>]*data-act="cat-more" data-id="${id}"`, 'u'));
  assert.match(backyardWindowView(state, {tab:'cats', selected:'mackerel', more:'rename'}), /data-cat-rename="mackerel"/u);
  assert.match(backyardWindowView(state, {tab:'cats', selected:'mackerel', more:'rehome'}), /data-cat-rehome="mackerel"/u);
  assert.match(backyardWindowView(state, {tab:'cats', selected:'mackerel', more:'release'}), /data-act="cat-release" data-id="mackerel"/u);

  const active = backyardWindowView(state, {tab:'cats', selected:'cheese'});
  assert.match(active, /<span class="ds-badge ds-badge--status yard-pet-badge" data-kind="active">동행<\/span>/u);
  assert.match(active, /class="ds-btn ds-btn--secondary ds-btn--sm cat-btn cat-home" data-act="cat-home" data-id="cheese"/u);
});

test('the roster is a strip of horizontal cards with a room filter that can include rehomed animals', () => {
  const state = fixture();
  assert.equal(rehomeAnimal(state, 'calico', {kind:'extra', name:'뒤뜰 돌보미', place:'tower0'}).ok, true);
  const room = backyardWindowView(state, {tab:'cats'});
  assert.equal(count(room, /class="yard-pet-tile[ "]/gu), 3, 'cheese, mackerel and coal stay in the room list');
  assert.match(room, /data-act="cat-tab" data-id="owned" aria-pressed="true">방·목장</u);
  assert.match(room, /data-act="cat-tab" data-id="collection" aria-pressed="false">분양 포함</u);
  assert.ok(!room.includes('data-kind="rehomed"'));
  assert.match(room, /<small>[^<]+ · 정 \d+<\/small>/u);

  const all = backyardWindowView(state, {tab:'cats', list:'collection', selected:'calico'});
  assert.equal(count(all, /class="yard-pet-tile[ "]/gu), 4);
  assert.match(all, /class="yard-pet-tile is-selected is-rehomed" data-act="cat-select" data-id="calico"/u);
  assert.match(all, /class="ds-card yard-entity-card yard-pet-hero is-rehomed"/u);
  assert.match(all, /class="yard-pet-homerow">.*?data-act="cat-reclaim" data-id="calico"/su, 'the family tab lists the new home');
});

test('four sub tabs hold visitors and family, room decor, the twelve duties, and the named codex', () => {
  const state = fixture();
  const view = sub => backyardWindowView(state, {tab:'cats', catSub:sub});
  const family = view('family');
  assert.equal(count(family, /class="yard-pet-subtab" role="tab"/gu), 4);
  assert.match(family, /data-id="family" aria-selected="true"><span class="ds-tab__label">방문 · 가족<\/span>/u);
  assert.match(family, /data-id="decor" aria-selected="false"><span class="ds-tab__label">방 꾸미기<\/span><span class="ds-badge ds-badge--count"[^>]*>\d+\/8<\/span>/u);
  assert.match(family, /data-id="duties" aria-selected="false"><span class="ds-tab__label">뒤뜰·목장 일<\/span><span class="ds-badge ds-badge--count"[^>]*>\d+\/12<\/span>/u);
  assert.match(family, /data-id="codex" aria-selected="false"><span class="ds-tab__label">명부 · 도감<\/span>/u);
  const hidden = html => [...html.matchAll(/role="tabpanel" id="cat-subpanel-(\w+)"[^>]*?( hidden)?>/gu)].filter(match => match[2]).map(match => match[1]);
  assert.deepEqual(hidden(family), ['decor', 'duties', 'codex']);
  assert.deepEqual(hidden(view('decor')), ['family', 'duties', 'codex']);
  assert.deepEqual(hidden(view('duties')), ['family', 'decor', 'codex']);
  assert.deepEqual(hidden(view('codex')), ['family', 'decor', 'duties']);
  assert.deepEqual(hidden(view('nonsense')), ['decor', 'duties', 'codex'], 'an unknown sub tab falls back to visitors and family');

  assert.ok(!family.includes('<details class="yard-animal-family"'), 'the family plan is no longer folded away');
  assert.match(family, /새끼 맞이하기 \(가족 계획\)/u);
  assert.match(family, /data-cat-breed-start="cat"/u);
  assert.match(family, /분양 보낸 집/u);
  assert.equal(count(family, /class="yard-pet-duty[ "]/gu), 12);
  assert.match(family, /뒤뜰 6성향 \(텃밭 · 연구실 · 둥지\)/u);
  assert.match(family, /목장 6성향 \(축사 · 우리 · 가공 · 마구간\)/u);
  const named = catRoster(state).filter(row => row.species === 'cat' && !row.stray).length;
  assert.equal(count(family, /class="yard-tile[ "]/gu), named);
  assert.match(family, new RegExp(`4 / ${named} 만남`, 'u'));
  assert.equal(count(family, /class="yard-tile is-unknown"/gu), named - 4);

  assert.equal(startAnimalBreeding(state, 'cheese', 'mackerel').ok, true);
  state.clock = {...state.clock, elapsedMinutes:state.clock.elapsedMinutes + DAY};
  const waiting = view('family');
  assert.match(waiting, /class="ds-progress yard-pet-progress" data-done="false" role="progressbar"[^>]*aria-valuenow="33"/u);
  state.clock = {...state.clock, elapsedMinutes:state.clock.elapsedMinutes + 2 * DAY};
  assert.match(view('family'), /class="ds-progress yard-pet-progress" data-done="true" role="progressbar"[^>]*aria-valuenow="100"/u);
});

test('the garden uses the unified DS parchment plot card inside the shared two-column frame', () => {
  const state = fixture();
  const garden = backyardWindowView(state, {tab:'garden'});
  assert.match(garden, /class="ds-card yard-entity-card yard-hero yard-plot[ "]/u);
  assert.ok(!garden.includes('yard-pet-hero'), 'the pet hero marker stays in the pet rooms');
  assert.ok(garden.includes('yard-pet-left') && garden.includes('yard-pet-right'));
});

test('pet room pathing connects main and side rooms through the doorway without crossing the partition wall', () => {
  for (const species of ['cat', 'dog']) {
    const room = NEST_ROOMS[species];
    const main = room.zones.find(z => z.id === 'main');
    const side = room.zones.find(z => z.id === 'side');
    // Same-room movement goes directly to destination
    const direct = planNestPath(species, main.x0 + 20, main.y0 + 20, main.x1 - 20, main.y1 - 20, () => 0.5);
    assert.equal(direct.length, 1);
    assert.deepEqual(direct[0], {x: main.x1 - 20, y: main.y1 - 20});

    // Cross-room movement routes through doorway y-range
    const cross = planNestPath(species, main.x0 + 20, main.y0 + 10, side.x0 + 20, side.y1 - 10, () => 0.5);
    assert.equal(cross.length, 3);
    assert.equal(cross[0].y, cross[1].y, 'doorway crossing stays horizontal');
    assert.ok(cross[0].y >= room.door.y0 && cross[0].y <= room.door.y1);
    assert.deepEqual(cross[2], {x: side.x0 + 20, y: side.y1 - 10});

    // Target picker can reach both main and side rooms
    const seen = new Set();
    for (let i = 0; i < 20; i++) seen.add(pickNestTarget(species, [], () => i / 20).zone);
    assert.ok(seen.has('main') && seen.has('side'), `${species} targets both main and side rooms`);
  }
});

test('the pet room status strip has a feed-all button that feeds all hungry pets of that species at once', () => {
  const state = fixture(); // 4 cats (cheese, mackerel, calico, coal) + 2 dogs (bori, dubu)
  assert.equal(nestFeedAllState(state, 'cat').ok, false, 'disabled without snacks');
  const emptyHtml = backyardWindowView(state, {tab: 'cats'});
  assert.match(emptyHtml, /data-act="cat-feed-all" data-id="cat" disabled/u);

  state.items[DRIED_ANCHOVY.id] = 3;
  state.items[DRIED_JERKY.id] = 5;
  const readyCats = backyardWindowView(state, {tab: 'cats'});
  assert.match(readyCats, /data-act="cat-feed-all" data-id="cat"(?![^>]*disabled)[^>]*><span>모두 먹이 \(3\)<\/span>/u);
  const partial = feedAllNestCats(state, 'cat');
  assert.equal(partial.ok, true);
  assert.equal(partial.fed, 3);
  assert.equal(partial.remaining, 1);
  assert.equal(state.items[DRIED_ANCHOVY.id], 0);
  assert.equal(state.items[DRIED_JERKY.id], 5, 'feeding cats does not touch dogs or jerky');

  const dogResult = feedAllNestCats(state, 'dog');
  assert.equal(dogResult.ok, true);
  assert.equal(dogResult.fed, 2);
  assert.equal(dogResult.remaining, 0);
  assert.equal(state.items[DRIED_JERKY.id], 3);
  assert.equal(nestFeedAllState(state, 'dog').ok, false, 'already fed today');
  validateRecord(state);
});

test('page companion popup keeps icon/label layout intact and freezes pet movement while open', () => {
  const catsCss = readFileSync(new URL('../dist/ui/cats.css', import.meta.url), 'utf8');
  assert.doesNotMatch(catsCss, /#page-cat-menu button span\s*\{\s*flex:\s*1/u, 'must not stretch .ds-icon spans inside #page-cat-menu buttons');
  assert.match(catsCss, /#page-cat-menu button > \.ds-icon\s*\{[^}]*flex:\s*none/u);
  assert.match(catsCss, /#page-cat\.is-menu-open \.cat-sprite,\s*#page-cat\.is-menu-open \.cat-sprite::before\s*\{\s*animation-play-state:\s*paused;\s*\}/u);

  // Build a minimal DOM harness to verify live freeze/unfreeze of #page-cat when #page-cat-menu opens and closes.
  const makeClassList = () => {
    const set = new Set();
    return {
      add: (...names) => names.forEach(n => set.add(n)),
      remove: (...names) => names.forEach(n => set.delete(n)),
      contains: name => set.has(name),
      toggle: (name, force) => {
        if (force === undefined) return set.has(name) ? (set.delete(name), false) : (set.add(name), true);
        if (force) set.add(name); else set.delete(name);
        return Boolean(force);
      },
      [Symbol.iterator]: () => set[Symbol.iterator](),
    };
  };
  const makeEl = tag => {
    const listeners = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id: '',
      hidden: false,
      isConnected: false,
      offsetWidth: 212,
      dataset: {},
      classList: makeClassList(),
      children: [],
      style: {
        left: '0px',
        bottom: '0px',
        transition: '',
        setProperty(k, v) { this[k] = v; },
      },
      _innerHTML: '',
      get innerHTML() { return this._innerHTML; },
      set innerHTML(val) {
        this._innerHTML = val;
        this._bubble = makeEl('span');
        this._sprite = makeEl('span');
        this._headB = makeEl('b');
      },
      textContent: '',
      setAttribute(k, v) { this[k] = v; },
      getBoundingClientRect() {
        const x = parseFloat(this.style.left) || 0;
        return {left: x, top: 680, right: x + 32, bottom: 712, width: 32, height: 32};
      },
      querySelector(sel) {
        if (sel === '.cat-sprite') return this._sprite;
        if (sel === '.page-cat-bubble') return this._bubble;
        if (sel === '.page-cat-menu-head b') return this._headB;
        return null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatch(type, evt) { for (const fn of [...(listeners.get(type) || [])]) fn(evt); },
      contains(target) { return target === this; },
      remove() { this.isConnected = false; },
    };
    return el;
  };
  const docListeners = new Map();
  const bodyChildren = [];
  const doc = {
    documentElement: {classList: makeClassList()},
    body: {
      appendChild(node) { node.isConnected = true; bodyChildren.push(node); return node; },
    },
    defaultView: {
      innerWidth: 1280,
      innerHeight: 720,
      getComputedStyle: el => ({left: el.style.left}),
      matchMedia: () => ({matches: false}),
    },
    createElement: tag => makeEl(tag),
    querySelector(sel) {
      if (sel === '.play-desk') {
        return {
          classList: makeClassList(),
          querySelector(sub) {
            if (sub === '.play-stage') return {getBoundingClientRect: () => ({left: 340, right: 872, width: 532, height: 640})};
            if (sub === '.d3-left') return {getBoundingClientRect: () => ({left: 32, right: 304, width: 272, height: 640})};
            return null;
          },
        };
      }
      return null;
    },
    getElementById(id) {
      if (id === 'play-tool') return {getBoundingClientRect: () => ({left: 908, right: 1248, width: 340, height: 640})};
      return null;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatchEvent() {},
  };

  const state = fixture();
  state.place = 'tower1';
  syncPageCat(state, doc);
  const petEl = bodyChildren.find(el => el.id === 'page-cat');
  assert.ok(petEl, '#page-cat mounts on play screen');

  // Open menu via contextmenu on sprite: pet must freeze immediately and mark is-menu-open.
  petEl.style.left = '512px';
  petEl.style.transition = 'left 2400ms linear, opacity 300ms';
  petEl._sprite.dispatch('contextmenu', {preventDefault() {}});

  const menuEl = bodyChildren.find(el => el.id === 'page-cat-menu');
  assert.ok(menuEl && menuEl.isConnected, '#page-cat-menu opens');
  assert.match(menuEl.innerHTML, /class="page-cat-menu-label"/u);
  assert.equal(petEl.classList.contains('is-menu-open'), true, '#page-cat pauses animation while menu is open');
  assert.equal(petEl.style.left, '512px', 'pet stops at its live horizontal coordinate');
  assert.equal(petEl.style.transition, 'opacity 300ms', 'walking transition is cancelled immediately');

  // Subsequent syncPageCat / mood updates must not move or re-pose the pet while menu is open.
  state.log = [...(state.log || []), {role: 'gm', text: '전투 승리!'}];
  syncPageCat(state, doc);
  assert.equal(petEl.style.left, '512px', 'pet stays frozen while menu remains open');
  assert.equal(petEl.classList.contains('is-menu-open'), true);

  // Pressing Escape closes the menu and releases the freeze.
  for (const fn of [...(docListeners.get('keydown') || [])]) fn({key: 'Escape'});
  assert.equal(menuEl.isConnected, false, 'Escape closes #page-cat-menu');
  assert.equal(petEl.classList.contains('is-menu-open'), false, 'closing menu removes is-menu-open');

  // Clean up hidden companion so background interval is a no-op during test teardown.
  syncPageCat(null, doc);
});

test('modal top tab bars share full-bleed alignment and unified ds-badge--count styling in D-3', () => {
  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(d3Css, /\.play-window\[data-panel="cat"\] \.yard-chip:not\(\.ds-badge\)/u, 'yard tab count badges inherit unified .ds-badge--count borders');
  assert.match(d3Css, /\.play-window\[data-panel="atlas"\] \.discovery-atlas-window > \.atlas-doc-tabs/u, 'atlas modal tab bar aligns edge-to-edge');
  assert.match(d3Css, /\.play-window\[data-panel="field"\] \.field-kit\s*\{\s*background:\s*transparent;/u, 'supply modal has no inset darker background seam');
  assert.doesNotMatch(d3Css, /\.kit-tab-num/u, 'legacy Roman numeral tab rules removed from supply modal');
});

test('pet room status strip buys snacks with a DS quantity control (5-step, capped by coins and 30)', () => {
  const state = fixture();
  state.field.coins = 12;

  for (const [tab, id, label] of [['cats', 'tower0-cat-buy', '마른 멸치'], ['dogs', 'tower0-cat-buy-jerky', '말린 고기 조각']]) {
    const html = backyardWindowView(state, {tab});
    const strip = html.slice(html.indexOf('yard-pet-status'), html.indexOf('yard-pane is-pet-layout'));
    assert.ok(strip.includes(`${label} · 개당 동 1`), `${tab} label`);
    assert.match(strip, /class="ds-qty-action ds-qty-action--xs yard-buy-pack__qty" data-ds-qty-action/u, `${tab} uses dsQtyAction`);
    assert.match(strip, /data-ds-stepper[^>]*data-min="5"[^>]*data-max="10"[^>]*data-step="5"|data-min="5"[^>]*data-max="10"/u, `${tab} stepper 5..10 with 12 coins`);
    assert.match(strip, new RegExp(`data-act="discover-city" data-id="${id}"[^>]*data-count="5"(?![^>]*disabled)`, 'u'));
    assert.doesNotMatch(strip, /yard-buy-pack__btn|30개 · 동 30/u, 'fixed 5 · 10 · 30 bundle buttons are gone');
  }

  state.field.coins = 50;
  const richStrip = backyardWindowView(state, {tab: 'cats'});
  assert.match(richStrip, /data-min="5"[^>]*data-max="30"/u);
  state.field.coins = 3;
  const poorStrip = backyardWindowView(state, {tab: 'cats'});
  assert.match(poorStrip, /data-act="discover-city" data-id="tower0-cat-buy"[^>]*disabled/u);
});

test('all backyard tabs unify top status strip height, borderless bar, chip sizing, and ds-btn--xs buttons to ranch baseline', () => {
  const state = fixture();
  state.field.coins = 50;
  state.tower.clearedFloors = Array.from({length: 16}, (_, i) => i);
  state.tower.highestFloor = 15;
  state.tower.yard = {...state.tower.yard, upgrades: {owned: ['garden-apiary']}};

  for (const tab of ['cats', 'dogs']) {
    const html = backyardWindowView(state, {tab});
    const strip = html.slice(html.indexOf('yard-pet-status'), html.indexOf('yard-pane is-pet-layout'));
    assert.match(strip, /class="yard-chip yard-status-who"/u);
    assert.match(strip, /class="yard-chip yard-status-stock"/u);
    assert.doesNotMatch(strip, /yard-status-sep/u);
    assert.equal((strip.match(/class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini/gu) || []).length, 2, `${tab} uses ds-btn--xs for feed-all and play`);
    assert.match(strip, /class="ds-btn ds-btn--secondary ds-btn--xs"[^>]*data-act="discover-city"/u, `${tab} snack buy is an xs DS button inside the quantity control`);
  }

  const gardenHtml = backyardWindowView(state, {tab: 'garden'});
  const gardenStrip = gardenHtml.slice(gardenHtml.indexOf('class="ds-status-bar yard-status"'), gardenHtml.indexOf('yard-pane is-pet-layout'));
  assert.match(gardenStrip, /class="ds-btn ds-btn--(?:primary is-primary|secondary) ds-btn--xs cat-btn is-mini" data-act="yard-apiary"/u);
  assert.match(gardenStrip, /class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini" data-act="yard-fetch"/u);

  const gateHtml = backyardWindowView(state, {tab: 'gate'});
  const gateStrip = gateHtml.slice(gateHtml.indexOf('gate-status'), gateHtml.indexOf('gate-layout'));
  assert.match(gateStrip, /class="gate-lead"/u, 'gate status presents one leading update');
  assert.doesNotMatch(gateStrip, /gate-count|끌림|다음 판정/u);
  assert.doesNotMatch(gateStrip, /yard-status-sep/u);

  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(d3Css, /\.yard-tabs \+ \.yard-room \{ margin-top:14px; \}/u);
  assert.doesNotMatch(d3Css, /\.yard-status\.yard-pet-status\s*\{[^}]*border-bottom:/u);
  assert.match(d3Css, /\.yard-room\[data-species\] \.cat-btn\.is-mini:not\(\.yard-pet-care-btn\):not\(\.ds-btn--xs\)/u);

  const yardCss = readFileSync(new URL('../dist/ui/yard.css', import.meta.url), 'utf8');
  assert.doesNotMatch(yardCss, /\.yard-pet-status\s*\{[^}]*border-bottom:/u);
  assert.match(yardCss, /\.yard-pet-cozy-pill\s*\{[^}]*height:\s*20px;[^}]*font-size:\s*11px;/u);
});

test('map-bearing menus unify L2 tabs, parchment surface tokens, corner badges, hotspots, overlays, and 2-col layout', async () => {
  const {houseWindowView} = await import('../dist/ui/yard.js');
  const {guildWindowView} = await import('../dist/ui/guild.js');
  const state = fixture();
  state.tower.clearedFloors = Array.from({length: 21}, (_, i) => i);
  state.tower.highestFloor = 20;

  // 1. L2 top tabs: house (3 tabs) uses fixed, backyard (5 tabs) uses scrollable, guild (4 tabs) uses fixed
  const kitchenHtml = houseWindowView(state, {tab: 'kitchen'});
  const wardrobeHtml = houseWindowView(state, {tab: 'wardrobe'});
  const labHtml = houseWindowView(state, {tab: 'lab'});
  const gardenHtml = backyardWindowView(state, {tab: 'garden'});
  const ranchHtml = backyardWindowView(state, {tab: 'ranch'});
  const catsHtml = backyardWindowView(state, {tab: 'cats'});
  const guildHtml = guildWindowView(state, {tab: 'lounge'});

  assert.match(kitchenHtml, /class="yard-tabs" data-ds-tabs="panel" data-layout="fixed"/u);
  assert.match(gardenHtml, /class="yard-tabs" data-ds-tabs="panel" data-layout="scrollable"/u);
  assert.match(guildHtml, /class="ds-tabs ds-tabs--panel scene-tabs guild-tabs" data-layout="fixed"/u);

  // 2. Right-column subtabs use L2 panel + ds-tab__label + tone badges everywhere
  assert.match(kitchenHtml, /class="yard-pet-subtab" role="tab" data-act="kitchen-sub" data-id="cook" aria-selected="true"><span class="ds-tab__label">요리하기<\/span><span class="ds-badge ds-badge--count" data-tone="accent">/u);
  assert.match(labHtml, /class="yard-pet-subtab" role="tab" data-act="lab-mode"[^>]*aria-selected="true"><span class="ds-tab__label">[^<]+<\/span><span class="ds-badge ds-badge--count" data-tone="accent">/u);
  assert.match(wardrobeHtml, /class="yard-pet-subtab" role="tab" data-act="wd-sub" data-id="mirror"[^>]*aria-selected="true"><span class="ds-tab__label">옷장 · 거울<\/span>/u);
  assert.match(guildHtml, /class="ds-tabs ds-tabs--panel guild-sub-tabs" data-layout="fixed"/u);

  // 3. All right-column parchment focus cards declare data-surface="parchment"
  for (const [label, html] of [
    ['garden', gardenHtml], ['ranch', ranchHtml], ['kitchen', kitchenHtml],
    ['wardrobe', wardrobeHtml], ['lab', labHtml], ['guild', guildHtml],
  ]) {
    assert.match(html, /data-surface="parchment"/u, `${label} parchment card declares data-surface="parchment"`);
  }

  // 4. All 552x336 maps include unified .cat-nest-note without dossier-mono
  for (const [label, html] of [['cats', catsHtml], ['garden', gardenHtml], ['ranch', ranchHtml], ['kitchen', kitchenHtml], ['wardrobe', wardrobeHtml], ['guild', guildHtml]]) {
    assert.match(html, /class="cat-nest-note"/u, `${label} map has unified .cat-nest-note`);
  }
  assert.doesNotMatch(catsHtml, /cat-nest-note dossier-mono|cat-nest-cozy dossier-mono/u);
  assert.doesNotMatch(ranchHtml, /cat-nest-note dossier-mono/u);

  // 5. Hotspots declare aria-pressed and use standard tone values (no orphan data-tone="table")
  assert.match(kitchenHtml, /class="ds-hotspot" data-act="kitchen-map" data-id="stove" aria-pressed="/u);
  assert.doesNotMatch(kitchenHtml, /data-tone="table"/u);
  assert.match(wardrobeHtml, /class="ds-hotspot wd-spot" data-act="wd-sub" data-id="mirror" aria-pressed="/u);

  // 6. CSS rules: 554px 2-col layout + 20px gap + 900px breakpoint + borderless below-map strip + speech bubble z-index 430 + bouncing caret
  const yardCss = readFileSync(new URL('../dist/ui/yard.css', import.meta.url), 'utf8');
  const guildCss = readFileSync(new URL('../dist/ui/guild.css', import.meta.url), 'utf8');
  const catsCss = readFileSync(new URL('../dist/ui/cats.css', import.meta.url), 'utf8');
  const diaryCss = readFileSync(new URL('../dist/ui/residence-diary.css', import.meta.url), 'utf8');

  assert.match(yardCss, /\.gate-bubble\.wd-say\s*\{[^}]*z-index:\s*430;/u);
  const dsTokens = readFileSync(new URL('../dist/ui/ds/tokens.css', import.meta.url), 'utf8');
  assert.match(dsTokens, /--ds-hotspot-z: 380;/u);
  assert.match(yardCss, /\.kx-stove-strip\s*\{[^}]*border:\s*0;\s*border-top:\s*1px solid/u);
  assert.match(yardCss, /\.ranch-actor\.is-selected::after\s*\{[^}]*animation:\s*cat-hop 900ms/u);
  assert.match(guildCss, /\.guild-hall-grid\s*\{[^}]*grid-template-columns:554px minmax\(0,1fr\);\s*gap:20px;/u);
  assert.match(guildCss, /\.guild-stage \.ds-hotspot\s*\{\s*--ds-hotspot-z: 150;\s*\}/u);
  assert.match(guildCss, /\.guild-stage-roster\s*\{\s*border:0;\s*border-top:1px solid/u);
  assert.match(guildCss, /\.guild-person\.is-selected::after\s*\{[^}]*animation:cat-hop 900ms/u);
  assert.match(guildCss, /@container guild-hall \(max-width:\s*899px\)/u);
  assert.match(catsCss, /\.cat-nest-cat\.is-selected \.cat-nest-name\s*\{\s*color:\s*var\(--ds-accent-hover/u);
  assert.match(diaryCss, /\.pixel\s*\{[^}]*border:1px solid var\(--ds-border-strong/u);

  // 7. Wardrobe map-preserving patch includes .yard-wardrobe and preserves .wd-say
  const yardJs = readFileSync(new URL('../dist/ui/yard.js', import.meta.url), 'utf8');
  assert.match(yardJs, /'\.yard-kitchen','\.yard-wardrobe'/u);
  assert.match(yardJs, /classList\?\.contains\('wd-say'\)/u);
});

test('backyard selected-entity cards (pets, ranch, garden) unify DS primitives, button order, manage popover, and LAICON icons', async () => {
  const {plantSeed} = await import('../dist/game/yard.js');
  const {YARD_ZONE_CROPS} = await import('../dist/game/yard-data.js');
  const {adoptLivestock} = await import('../dist/game/ranch.js');
  const state = fixture();
  state.tower.clearedFloors = Array.from({length: 21}, (_, i) => i);
  state.tower.highestFloor = 20;
  state.field.coins = 50000;
  state.items[YARD_ZONE_CROPS[0].seed.id] = 2;
  plantSeed(state, 0, YARD_ZONE_CROPS[0].seed.id);
  const chick = adoptLivestock(state, 'chicken', 'Orpington');
  assert.equal(chick.ok, true);
  state.tower.cats.owned[0].happyUntil = (state.clock.elapsedMinutes || 0) + 600;

  const petHtml = backyardWindowView(state, {tab: 'cats', selected: 'cheese'});
  const ranchHtml = backyardWindowView(state, {tab: 'ranch', ranchFacility: 'coop', ranchSelected: chick.animal.uid});
  const ranchMenuHtml = backyardWindowView(state, {tab: 'ranch', ranchFacility: 'coop', ranchSelected: chick.animal.uid, ranchMore: 'menu'});
  const gardenHtml = backyardWindowView(state, {tab: 'garden', plot: 0});

  for (const [label, html] of [['pets', petHtml], ['ranch', ranchHtml], ['garden', gardenHtml]]) {
    assert.match(html, /class="ds-card yard-entity-card\b/u, `${label} uses .ds-card.yard-entity-card`);
    assert.match(html, /class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb\b/u, `${label} uses frameless 64px .ds-thumb--lg`);
    assert.match(html, /class="ds-metric yard-entity-metric\b/u, `${label} uses .ds-metric progress bar`);
    assert.match(html, /<dl class="yard-entity-facts\b/u, `${label} uses unified 2-col <dl class="yard-entity-facts">`);
    assert.match(html, /class="ds-btn-group[^"]*" data-layout="hug"/u, `${label} uses .ds-btn-group[data-layout="hug"]`);
    assert.ok(!html.includes('♥'), `${label} must not emit raw OS heart emoji`);
  }

  assert.ok(petHtml.indexOf('data-act="cat-feed-nest"') < petHtml.indexOf('data-act="cat-home"'), 'pets places feed (secondary) before companion (primary)');
  assert.ok(ranchHtml.indexOf('data-act="ranch-feed"') < ranchHtml.indexOf('data-act="ranch-harvest"'), 'ranch places feed (secondary) before harvest (primary)');
  assert.ok(gardenHtml.indexOf('data-act="yard-water"') < gardenHtml.indexOf('data-act="yard-harvest"'), 'garden places water (secondary) before harvest (primary)');

  assert.ok(!ranchHtml.includes('ranch-husbandry'), 'ranch no longer renders legacy dashed <details class="ranch-husbandry">');
  assert.match(ranchMenuHtml, /class="ds-menu ds-popover yard-pet-menu" role="menu"/u);
  for (const id of ['rename', 'breed', 'sell']) {
    assert.match(ranchMenuHtml, new RegExp(`role="menuitem"[^>]*data-act="ranch-more" data-id="${id}"`, 'u'));
  }

  // Legacy .yard-hero / .yard-plot-bulk / .cat-btn rules must never override .ds-btn or .yard-entity-card
  const yardCss = readFileSync(new URL('../dist/ui/yard.css', import.meta.url), 'utf8');
  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(yardCss, /\.ds-card\.yard-entity-card\s*\{[^}]*align-items:\s*stretch;/u);
  assert.match(yardCss, /\.yard-hero:not\(\.yard-entity-card\)\s*\{/u);
  assert.match(yardCss, /\.yard-plot-bulk:not\(\.yard-entity-aux\):not\(\.ds-btn-group\)/u);
  assert.match(yardCss, /\.yard-entity-aux \.yard-care-gain\s*\{[^}]*margin-left:\s*0;/u);
  assert.match(d3Css, /\.play-window:is\(\[data-panel="cat"\],\[data-panel="house"\]\) \.cat-btn:not\(\.ds-btn\)\s*\{/u);
});
