import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {initialCats} from '../dist/game/cats.js';
import {DAY_MIN, RANCH_ALL_BREEDS, RANCH_FACILITIES, RANCH_SPECIES, RANCH_SPECIES_LIST} from '../dist/game/ranch-data.js';
import {selectRanchMount} from '../dist/game/ranch.js';
import {setHousemate} from '../dist/game/yard.js';
import {RANCH_SCENES, ranchSceneOf, ranchView, resetRanchDutyPreview, startRanchPasture, syncRanchStage} from '../dist/ui/ranch.js';
import {backyardWindowView} from '../dist/ui/yard.js';

const FACILITIES = ['coop', 'barn', 'stable'];
const BACKGROUNDS = {coop:'ranch.png', barn:'ranch-barn.png', stable:'ranch-stable.png'};
const DUTIES = {coop:['cheese', 'mackerel'], barn:['coal', 'bell'], stable:['gull', 'willow']};
const attrs = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/gu)].map(match => [match[1], match[2]]));
const tags = (html, kind) => [...html.matchAll(new RegExp('<' + kind + '\\b[^>]*>', 'gu'))].map(([tag]) => attrs(tag));
const stageTag = html => tags(html, 'div').find(row => row.class?.split(' ').includes('ranch-pasture-stage'));
const actorTags = html => tags(html, 'button').filter(row => row['data-ranch-actor']);
const tileTags = html => tags(html, 'button').filter(row => row['data-act'] === 'ranch-select');
const dutyTags = html => tags(html, 'span').filter(row => row['data-ranch-duty']);
const herd = state => state.tower.yard.ranch;
const expectedIds = (state, facility) => herd(state).animals
  .filter(animal => RANCH_SPECIES[animal.species].facility === facility).map(animal => animal.uid);

function fixture() {
  const state = createGame({name:'시설 지도 검수', sheet:{level:'30'}});
  state.id = 'ranch-facilities-slot';
  state.place = 'tower0';
  const floors = Array.from({length:22}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:21, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 20), observedFloors:floors.slice(1).filter(floor => floor <= 20),
    hornObserved:true, cats:initialCats(state.id)});
  state.clock = {...state.clock, elapsedMinutes:10 * DAY_MIN};
  herd(state).builds = {coop:3, barn:3, stable:3};
  herd(state).animals = RANCH_SPECIES_LIST.map(species => {
    const breed = RANCH_ALL_BREEDS.find(row => row.species === species.id);
    return {uid:'facility-' + species.id, species:species.id, breed:breed.id, name:'지도 ' + species.label, nameCustom:true,
      bornAt:0, lastProduceAt:state.clock.elapsedMinutes, boost:0, fedDay:-1,
      ...(species.id === 'horse' ? {tack:{bridle:true, saddle:true}} : {})};
  });
  state.tower.cats.owned = Object.values(DUTIES).flat().map(id => ({id, points:5, fedDay:null, firsts:[], minutes:0}));
  herd(state).duties = structuredClone(DUTIES);
  validateRecord(state);
  return state;
}

test('three facility maps replace the all tab and invalid or omitted choices open the coop', () => {
  const state = fixture();
  for (const facility of [undefined, 'all', 'unknown', null]) {
    const html = ranchView(state, {facility});
    const buttons = tags(html, 'button').filter(row => row['data-act'] === 'ranch-facility');
    assert.deepEqual(buttons.map(row => row['data-id']), FACILITIES);
    assert.deepEqual(buttons.filter(row => row['aria-pressed'] === 'true').map(row => row['data-id']), ['coop']);
    assert.equal(stageTag(html)['data-ranch-facility'], 'coop');
    assert.deepEqual(actorTags(html).map(row => row['data-ranch-actor']), expectedIds(state, 'coop'));
  }
  assert.equal(stageTag(backyardWindowView(state, {tab:'ranch'}))['data-ranch-facility'], 'coop');
});

test('each facility has its own real pixel map, livestock list and matching animal selection', () => {
  const state = fixture(), backgrounds = new Set();
  for (const facility of FACILITIES) {
    const ids = expectedIds(state, facility), selected = ids.at(-1);
    const html = backyardWindowView(state, {tab:'ranch', ranchFacility:facility, ranchSelected:selected});
    const stage = stageTag(html);
    assert.equal(stage['data-ranch-facility'], facility);
    assert.ok(stage.style.includes(`./assets/yard/${BACKGROUNDS[facility]}`));
    backgrounds.add(stage.style);
    assert.deepEqual(actorTags(html).map(row => row['data-ranch-actor']), ids);
    assert.deepEqual(tileTags(html).map(row => row['data-id']), ids);
    assert.equal(html.includes('class="ranch-incubator"'), facility === 'coop', 'the incubator belongs to the coop');
    assert.deepEqual(actorTags(html).filter(row => row['aria-pressed'] === 'true').map(row => row['data-ranch-actor']), [selected]);
    assert.ok(html.includes(`data-ranch-selected="${selected}"`));
    const renameHtml = backyardWindowView(state, {tab:'ranch', ranchFacility:facility, ranchSelected:selected, ranchMore:'rename'});
    assert.ok(renameHtml.includes(`data-ranch-rename="${selected}"`));
    const png = readFileSync(new URL('../dist/assets/yard/' + BACKGROUNDS[facility], import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [276, 168]);
  }
  assert.equal(backgrounds.size, 3);
});

test('an unavailable selection falls back inside its facility and an empty facility shows no other herd', () => {
  const state = fixture();
  for (const facility of FACILITIES) {
    const foreign = herd(state).animals.find(animal => RANCH_SPECIES[animal.species].facility !== facility).uid;
    for (const selected of ['missing-animal', foreign]) {
      const html = ranchView(state, {facility, selected});
      assert.ok(html.includes(`data-ranch-selected="${expectedIds(state, facility)[0]}"`));
      assert.ok(!html.includes(`data-ranch-selected="${foreign}"`));
    }
  }
  herd(state).animals = herd(state).animals.filter(animal => RANCH_SPECIES[animal.species].facility !== 'barn');
  const html = ranchView(state, {facility:'barn', selected:'facility-horse'});
  assert.deepEqual(actorTags(html), []);
  assert.deepEqual(tileTags(html), []);
  assert.ok(html.includes('<strong>가축이 없다</strong>'));
});

test('browsing a stable animal keeps the RP mount until it is explicitly selected', () => {
  const state = fixture();
  const first = herd(state).animals.find(animal => animal.species === 'horse');
  const second = {...first, uid:'facility-second-horse', name:'새 말'};
  herd(state).animals.push(second);
  const button = html => tags(html, 'button').find(row => row['data-act'] === 'ranch-select-mount');
  const card = uid => ranchView(state, {facility:'stable', selected:uid});
  const before = JSON.stringify(state);

  assert.match(card(first.uid), /class="ds-badge ds-badge--status yard-chip" data-tone="success">RP 탈것<\/span>/u);
  assert.equal(button(card(first.uid)), undefined);
  assert.equal(button(card(second.uid))?.['data-id'], second.uid);
  assert.doesNotMatch(card(second.uid), /class="ds-badge ds-badge--status yard-chip" data-tone="success">RP 탈것<\/span>/u);
  assert.equal(button(ranchView(state, {facility:'coop'})), undefined);
  assert.equal(JSON.stringify(state), before);

  state.pendingReply = {};
  assert.match(card(second.uid), /data-act="ranch-select-mount"[^>]+ disabled/u);
  state.pendingReply = null;
  assert.equal(selectRanchMount(state, second.uid).ok, true);
  assert.match(card(second.uid), /class="ds-badge ds-badge--status yard-chip" data-tone="success">RP 탈것<\/span>/u);
  assert.equal(button(card(second.uid)), undefined);
  assert.equal(button(card(first.uid))?.['data-id'], first.uid);
});

test('the stable distinguishes both riders and offers a way to release a reserved mount', () => {
  const state = fixture();
  const first = herd(state).animals.find(animal => animal.species === 'horse');
  const second = {...first, uid:'facility-second-horse', name:'새 말'};
  herd(state).animals.push(second);
  const card = uid => ranchView(state, {facility:'stable', selected:uid});
  const button = (uid,rider) => [...card(uid).matchAll(/<button\b[^>]*data-act="ranch-select-mount"[^>]*>/gu)]
    .find(([tag]) => attrs(tag)['data-rider'] === rider)?.[0] || '';

  assert.equal(button(second.uid,'housemate'),'');
  setHousemate(state,'원새벽');
  assert.match(card(first.uid), />내 RP 탈것<\/span>/u);
  assert.match(button(first.uid,'housemate'), /disabled title="내 RP 탈것이야/u);
  assert.match(button(second.uid,'housemate'), /aria-label="새 말 · 원새벽의 RP 탈것으로 지정"/u);
  assert.doesNotMatch(button(second.uid,'housemate'), /\bdisabled\b/u);

  assert.equal(selectRanchMount(state,second.uid,'housemate').ok,true);
  assert.match(card(second.uid), />동거인 RP 탈것<\/span>/u);
  assert.match(card(first.uid), /<small>동거인 RP 탈것 · /u);
  assert.match(button(second.uid,'player'), /disabled title="동거인의 RP 탈것이야/u);
  assert.match(button(second.uid,'housemate'), /data-ranch-mount-clear aria-label="새 말 · 원새벽의 RP 탈것 지정 해제"/u);
  assert.doesNotMatch(button(second.uid,'housemate'), /\bdisabled\b/u);

  assert.equal(selectRanchMount(state,null,'housemate').ok,true);
  assert.equal(selectRanchMount(state,second.uid).ok,true);
  assert.equal(selectRanchMount(state,first.uid,'housemate').ok,true);
  assert.match(card(second.uid), />내 RP 탈것<\/span>/u);
  assert.match(card(first.uid), />동거인 RP 탈것<\/span>/u);
});

test('switching maps preserves the entire save and the facility-specific random duty representative', t => {
  let roll = 0;
  t.mock.method(Math, 'random', () => roll);
  resetRanchDutyPreview();
  t.after(() => resetRanchDutyPreview());
  const state = fixture(), before = JSON.stringify(state), shown = new Map();
  for (const facility of FACILITIES) {
    const duties = dutyTags(ranchView(state, {facility}));
    assert.equal(duties.length, 1);
    assert.equal(duties[0]['data-ranch-duty-zone'], facility);
    assert.equal(duties[0]['data-ranch-duty'], DUTIES[facility][0]);
    shown.set(facility, duties);
  }
  roll = 0.999;
  for (const facility of [...FACILITIES].reverse()) {
    assert.deepEqual(dutyTags(ranchView(state, {facility, sub:'process'})), shown.get(facility));
    assert.equal(JSON.stringify(state), before, 'map and display changes never alter animal records or effects');
  }
});

const camel = value => value.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());
function element(attributes = {}) {
  const node = {dataset:{}, style:{}, children:[], isConnected:true, title:attributes.title ?? '',
    setAttribute(key, value) {
      attributes[key] = String(value);
      if (key.startsWith('data-')) this.dataset[camel(key.slice(5))] = String(value);
      if (key === 'style') for (const part of String(value).split(';').filter(Boolean)) {
        const colon = part.indexOf(':');
        this.style[camel(part.slice(0, colon))] = part.slice(colon + 1);
      }
    },
    getAttribute:key => attributes[key] ?? null,
    hasAttribute:key => Object.hasOwn(attributes, key),
    append(...children) { for (const child of children) { child.remove(); this.children.push(child); child.parent = this; } },
    replaceChildren(...children) { for (const child of this.children) child.parent = null; this.children = []; this.append(...children); },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; },
    replaceWith(next) {
      const parent = this.parent, index = parent.children.indexOf(this);
      next.remove(); parent.children[index] = next; next.parent = parent; this.parent = null;
    },
    querySelectorAll:() => node.children.filter(child => child.dataset.ranchActor),
    querySelector:selector => selector === '.ranch-sprite' ? node.sprite : null,
  };
  const classes = new Set((attributes.class ?? '').split(' '));
  node.classList = {contains:key => classes.has(key), toggle(key, on) { on ? classes.add(key) : classes.delete(key); }};
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (node.dataset.ranchActor) {
    node.dataset.hold = '10000';
    node.sprite = {dataset:{px:node.dataset.size}, style:{}, querySelectorAll:() => []};
  }
  return node;
}
function mapDOM(html) {
  const stage = element(stageTag(html));
  stage.append(...actorTags(html).map(element), ...dutyTags(html).map(element));
  return stage;
}
const foot = actor => {
  const {x, y, size, swim} = actor.dataset;
  return [Number(x) + Number(size) / 2, Number(y) + Number(size) * (swim === '1' ? 0.6 : 1) - (swim === '1' ? 0 : 4)];
};
const within = (zones, [x, y]) => zones.some(([left, top, right, bottom]) => x >= left && x <= right && y >= top && y <= bottom);

test('the live map patch replaces facility backgrounds and actors, but retains motion within one facility', () => {
  const state = fixture(), current = mapDOM(ranchView(state, {facility:'coop'}));
  for (const facility of ['barn', 'stable', 'coop']) {
    const previousActors = [...current.querySelectorAll('[data-ranch-actor]')];
    previousActors[0].dataset.x = '999';
    const fresh = mapDOM(ranchView(state, {facility}));
    const expectedBackground = fresh.style.backgroundImage;
    const expectedCoordinates = fresh.querySelectorAll('[data-ranch-actor]').map(actor => actor.dataset.x);
    assert.equal(syncRanchStage(current, fresh), true);
    assert.equal(current.dataset.ranchFacility, facility);
    assert.equal(current.style.backgroundImage, expectedBackground);
    assert.equal(current.getAttribute('aria-label'), RANCH_FACILITIES[facility].label + ' 지도');
    assert.deepEqual(current.querySelectorAll('[data-ranch-actor]').map(actor => actor.dataset.ranchActor), expectedIds(state, facility));
    assert.deepEqual(current.querySelectorAll('[data-ranch-actor]').map(actor => actor.dataset.x), expectedCoordinates);
    assert.ok(previousActors.every(actor => !current.children.includes(actor)), 'the previous map leaves no old actor behind');
    const retained = current.querySelectorAll('[data-ranch-actor]')[0];
    retained.dataset.x = '321.25';
    retained.dataset.frame = '17';
    retained.style.transform = 'translate(15px, 0px)';
    syncRanchStage(current, mapDOM(ranchView(state, {facility, selected:retained.dataset.ranchActor})));
    assert.equal(current.querySelectorAll('[data-ranch-actor]')[0], retained);
    assert.equal(retained.dataset.x, '321.25');
    assert.equal(retained.dataset.frame, '17');
    assert.equal(retained.style.transform, 'translate(15px, 0px)');
  }
});

test('capacity-sized herds and eight swimming ducks spawn inside their own map’s walkable ground', () => {
  const state = fixture(), originals = structuredClone(herd(state).animals);
  herd(state).animals = FACILITIES.flatMap(facility => {
    const {capacities} = RANCH_FACILITIES[facility];
    herd(state).builds[facility] = capacities.length-1;
    const candidates = originals.filter(animal => RANCH_SPECIES[animal.species].facility === facility);
    return Array.from({length:capacities.at(-1)}, (_, index) => ({
      ...structuredClone(candidates[index % candidates.length]), uid:facility + '-full-' + index,
    }));
  });
  validateRecord(state);
  const check = facility => {
    const scene = RANCH_SCENES[facility], actors = mapDOM(ranchView(state, {facility})).querySelectorAll('[data-ranch-actor]');
    assert.equal(actors.length, RANCH_FACILITIES[facility].capacities.at(-1));
    for (const actor of actors) {
      assert.ok(within(actor.dataset.swim === '1' ? scene.pond : scene.land, foot(actor)), actor.dataset.ranchActor + ' initial foot');
      const {x, y, size} = actor.dataset;
      assert.ok(Number(x) >= 0 && Number(y) >= 0 && Number(x) + Number(size) <= 552 && Number(y) + Number(size) <= 336);
    }
    if (facility === 'stable') {
      const positions = actors.map(actor => foot(actor)[0]).sort((a,b) => a-b);
      assert.ok(positions.slice(1).every((x,index) => x-positions[index]>=64), 'each horse has its own starting spot');
    }
    return actors;
  };
  for (const facility of FACILITIES) check(facility);
  const duck = originals.find(animal => animal.species === 'duck');
  herd(state).animals = Array.from({length:8}, (_, index) => ({...structuredClone(duck), uid:'duck-' + index}));
  assert.ok(check('coop').every(actor => actor.dataset.swim === '1'));
});

test('all four walking boundaries turn animals back and keep live frames inside the selected map', t => {
  const state = fixture();
  for (const facility of FACILITIES) {
    const scene = RANCH_SCENES[facility], [left, top, right, bottom] = scene.land[0];
    const stage = mapDOM(ranchView(state, {facility}));
    const sample = actorTags(ranchView(state, {facility})).find(actor => actor['data-swim'] !== '1');
    const edges = [[3,left+0.01,(top+bottom)/2],[1,right-0.01,(top+bottom)/2],
      [2,(left+right)/2,top+0.01],[0,(left+right)/2,bottom-0.01]];
    const actors = edges.map(([dir, x, y], index) => {
      const actor = element({...sample, 'data-ranch-actor':'edge-' + index}), size = Number(actor.dataset.size);
      Object.assign(actor.dataset, {dir:String(dir), x:String(x-size/2), y:String(y-size+4)});
      return actor;
    });
    stage.replaceChildren(...actors);
    let tick;
    const doc = {hidden:false, querySelector:() => stage, defaultView:{
      requestAnimationFrame:callback => { tick = callback; return 1; },
      cancelAnimationFrame:() => {}, matchMedia:() => ({matches:false}),
    }};
    const stop = startRanchPasture(doc);
    t.after(() => stop());
    tick(0); tick(16);
    for (let index = 0; index < actors.length; index++) assert.equal(Number(actors[index].dataset.dir), (edges[index][0]+2)%4, facility + ' boundary turns inward');
    for (let frame = 2; frame <= 300; frame++) {
      tick(frame * 16);
      for (const actor of actors) {
        assert.ok(within(scene.land, foot(actor)), facility + ' keeps feet on land');
        const {x, y, size} = actor.dataset;
        assert.ok(Number(x) >= 0 && Number(y) >= 0 && Number(x)+Number(size) <= 552 && Number(y)+Number(size) <= 336);
      }
    }
  }
});

test('dinosaurs spawn across pond and land and swim smoothly across the dock in coop and coop2', t => {
  const state = fixture();
  herd(state).builds.coop2 = 3;
  const dinoBreeds = RANCH_ALL_BREEDS.filter(row => row.species === 'dino');
  assert.equal(dinoBreeds.length, 8);
  herd(state).animals = [
    ...dinoBreeds.map((breed, index) => ({
      uid:'dino-c1-' + index, species:'dino', breed:breed.id, name:'공룡 ' + index, nameCustom:true,
      bornAt:0, lastProduceAt:state.clock.elapsedMinutes, boost:0, fedDay:-1,
    })),
    ...dinoBreeds.slice(0, 4).map((breed, index) => ({
      uid:'dino-c2-' + index, species:'dino', breed:breed.id, name:'둘째공룡 ' + index, nameCustom:true,
      bornAt:0, lastProduceAt:state.clock.elapsedMinutes, boost:0, fedDay:-1, house:2,
    })),
  ];
  validateRecord(state);

  for (const facility of ['coop', 'coop2']) {
    const scene = ranchSceneOf(facility);
    const html = ranchView(state, {facility});
    const actors = mapDOM(html).querySelectorAll('[data-ranch-actor]');
    assert.ok(actors.length >= 4);
    assert.ok(actors.every(actor => actor.dataset.spriteType === 'duck' && actor.dataset.amphibious === '1'));
    assert.ok(actors.some(actor => actor.dataset.swim === '1'), facility + ' spawns swimming dinos');
    assert.ok(actors.some(actor => actor.dataset.swim === '0'), facility + ' spawns land dinos');
    for (const actor of actors) {
      assert.ok(within(actor.dataset.swim === '1' ? scene.pond : scene.land, foot(actor)), actor.dataset.ranchActor + ' initial foot');
    }

    // Walk one dinosaur from land across the wooden dock into the pond, then swim back out onto land.
    const toPondDir = facility === 'coop' ? 3 : 1;
    const toLandDir = facility === 'coop' ? 1 : 3;
    const [shoreLeft, shoreTop, shoreRight, shoreBottom] = scene.shore[0];
    const startFootX = facility === 'coop' ? shoreRight + 4 : shoreLeft - 4;
    const startFootY = (shoreTop + shoreBottom) / 2;
    const stage = mapDOM(html);
    const walker = element({...actorTags(html)[0], 'data-ranch-actor':'dino-swim-test'});
    const size = Number(walker.dataset.size);
    Object.assign(walker.dataset, {
      swim:'0', amphibious:'1', pose:'walk', hold:'10000',
      dir:String(toPondDir), x:String(startFootX - size / 2), y:String(startFootY - size + 4),
    });
    stage.replaceChildren(walker);

    let tick;
    const doc = {hidden:false, querySelector:() => stage, defaultView:{
      requestAnimationFrame:callback => { tick = callback; return 1; },
      cancelAnimationFrame:() => {}, matchMedia:() => ({matches:false}),
    }};
    const stop = startRanchPasture(doc);
    t.after(() => stop());

    tick(0);
    let enteredPond = false;
    for (let frame = 1; frame <= 160; frame++) {
      tick(frame * 16);
      if (walker.dataset.swim === '1') {
        enteredPond = true;
        assert.ok(within(scene.pond, foot(walker)), facility + ' enters pond cleanly');
        assert.ok(walker.sprite.style.backgroundPosition.endsWith(`-${(7 + toPondDir) * size}px`), facility + ' switches to swimming sprite row');
        break;
      }
    }
    assert.equal(enteredPond, true, facility + ' dino crosses dock into pond');

    // Now reverse direction and swim back out onto the dock/land.
    walker.dataset.dir = String(toLandDir);
    let exitedPond = false;
    for (let frame = 161; frame <= 360; frame++) {
      tick(frame * 16);
      if (walker.dataset.swim === '0') {
        exitedPond = true;
        assert.ok(within([...scene.land, ...scene.shore], foot(walker)), facility + ' climbs back onto dock/land');
        assert.ok(walker.sprite.style.backgroundPosition.endsWith(`-${toLandDir * size}px`), facility + ' switches back to land sprite row');
        break;
      }
    }
    assert.equal(exitedPond, true, facility + ' dino swims back onto dock/land');
  }
});
