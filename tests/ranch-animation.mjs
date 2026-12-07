import test from 'node:test';
import assert from 'node:assert/strict';
import {startRanchPasture, reactRanchActor, syncRanchStage} from '../dist/ui/ranch.js';

function animal(type = 'horse', options = {}) {
  const size = type === 'horse' || type === 'barn' ? 64 : 32;
  const x = options.x ?? 300, y = options.y ?? 180;
  const tack = type === 'horse' ? [{style:{}}, {style:{}}] : [];
  const sprite = {dataset:{px:String(size)}, style:{width:size+'px', height:size+'px'},
    querySelectorAll:() => tack};
  const labels = new Set(), name = {textContent:'보리'};
  const actor = {
    dataset:{ranchActor:options.id ?? type, spriteType:type, swim:'0', size:String(size),
      x:String(x), y:String(y), frame:'0', pose:options.pose ?? 'walk',
      dir:String(options.dir ?? 1), hold:'10000', sig:options.sig ?? 'original'},
    style:{left:x+'px', top:y+'px', width:size+'px', height:size+'px'},
    sprite, tack, pops:[], name,
    querySelector:selector => selector === '.ranch-sprite' ? sprite
      : selector === '.cat-nest-name' ? name : actor.pops.find(pop => !pop.removed) ?? null,
    appendChild(pop) { this.pops.push(pop); },
    hasAttribute:key => key === 'data-ranch-actor',
    classList:{contains:key => labels.has(key), toggle(key, on) { on ? labels.add(key) : labels.delete(key); }},
    setAttribute(key, value) { this[key] = value; },
    getAttribute(key) { return this[key] ?? null; },
    remove() { this.parent.children = this.parent.children.filter(child => child !== this); },
    replaceWith(next) {
      const index = this.parent.children.indexOf(this);
      this.parent.children[index] = next;
      next.parent = this.parent;
    },
  };
  return actor;
}

function stageOf(actors) {
  const stage = {isConnected:true, panelHidden:false, children:actors,
    closest:() => stage.panelHidden ? {hidden:true} : null,
    querySelectorAll:() => stage.children,
    append(actor) { this.children.push(actor); actor.parent = this; },
  };
  for (const actor of actors) actor.parent = stage;
  return stage;
}

function clock(t, actors) {
  let handle = 0, now = 0;
  const queued = new Map(), media = {matches:false}, stage = stageOf(actors);
  const doc = {hidden:false, missing:false,
    querySelector:() => doc.missing ? null : stage,
    createElement:() => ({removed:false, remove() { this.removed = true; }}),
    defaultView:{
      requestAnimationFrame(callback) { queued.set(++handle, callback); return handle; },
      cancelAnimationFrame:id => queued.delete(id),
      matchMedia:() => media,
    },
  };
  for (const actor of actors) actor.ownerDocument = doc;
  const stop = startRanchPasture(doc);
  t.after(() => stop());
  const step = timestamp => {
    now = timestamp;
    const callbacks = [...queued.values()];
    queued.clear();
    for (const callback of callbacks) callback(timestamp);
  };
  return {doc, stage, media, queued, stop, step, get now() { return now; },
    to(timestamp, stepMs = 16) {
      while (now + stepMs < timestamp) step(now + stepMs);
      if (now < timestamp) step(timestamp);
    },
  };
}

const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-7,
  `${message}: expected ${expected}, got ${actual}`);
const snapshot = actor => ({dataset:{...actor.dataset}, style:{...actor.style}, sprite:{...actor.sprite.style}});

test('60Hz and 120Hz deliver identical species speeds and independent behaviour cadence', t => {
  const results = [];
  for (const hz of [60, 120]) {
    const actors = ['small', 'duck', 'barn', 'horse'].map(type => animal(type));
    const run = clock(t, actors);
    run.step(0);
    for (let i = 1; i <= hz; i++) run.step(i * 1000 / hz);
    results.push(actors.map(actor => Number(actor.dataset.x) - 300));
    for (const [index, speed] of [32, 32, 24, 40].entries()) {
      close(results.at(-1)[index], speed, `${hz}Hz ${actors[index].dataset.spriteType} distance`);
      assert.equal(actors[index].dataset.hold, '9996', 'behaviour advances four times per second');
      assert.equal(actors[index].dataset.frame, '8', 'walking advances eight frames per second');
    }
  }
  results[0].forEach((value, index) => close(value, results[1][index], 'refresh-rate independence'));
});

test('walking changes sprite every 125ms while grazing stays on its 220ms cadence', t => {
  const walking = animal('horse'), grazing = animal('small', {pose:'graze'});
  const run = clock(t, [walking, grazing]);
  run.step(0);
  const firstWalk = walking.sprite.style.backgroundPosition, firstGraze = grazing.sprite.style.backgroundPosition;
  let spriteWrites = 0;
  for (const layer of [walking.sprite, ...walking.tack]) {
    layer.style = new Proxy(layer.style, {set(target, key, value) {
      spriteWrites++;
      target[key] = value;
      return true;
    }});
  }
  run.to(124);
  assert.equal(walking.sprite.style.backgroundPosition, firstWalk);
  assert.equal(spriteWrites, 0, 'movement-only frames do not rewrite sprite or tack styles');
  run.to(125);
  assert.notEqual(walking.sprite.style.backgroundPosition, firstWalk);
  assert.equal(spriteWrites, 3, 'the next sprite frame updates one base crop and both tack crops');
  assert.equal(walking.dataset.frame, '1');
  run.to(219);
  assert.equal(grazing.sprite.style.backgroundPosition, firstGraze);
  run.to(220);
  assert.notEqual(grazing.sprite.style.backgroundPosition, firstGraze);
  assert.equal(grazing.dataset.frame, '1');
  run.to(249);
  assert.equal(walking.dataset.frame, '1');
  run.to(250);
  assert.equal(walking.dataset.frame, '2');
  assert.equal(grazing.dataset.x, '300', 'grazing does not walk');
});

test('hidden tabs, reduced motion and unavailable or hidden stages pause and resume without a jump', t => {
  const actor = animal(), run = clock(t, [actor]);
  run.step(0);
  run.to(32);
  const pauseCases = [
    value => { run.doc.hidden = value; },
    value => { run.media.matches = value; },
    value => { run.doc.missing = value; },
    value => { run.stage.isConnected = !value; },
    value => { run.stage.panelHidden = value; },
  ];
  for (const setPaused of pauseCases) {
    const before = snapshot(actor);
    setPaused(true);
    run.step(run.now + 5000);
    assert.deepEqual(snapshot(actor), before, 'paused frames do not mutate animation');
    setPaused(false);
    run.step(run.now + 5000);
    assert.deepEqual(snapshot(actor), before, 'first resumed frame only sets the clock baseline');
    run.step(run.now + 16);
    close(Number(actor.dataset.x) - Number(before.dataset.x), 0.64, 'normal movement resumes');
  }
});

test('a delayed foreground frame is clamped and a backward clock never reverses movement', t => {
  const actor = animal(), run = clock(t, [actor]);
  run.step(0);
  run.step(5000);
  close(Number(actor.dataset.x), 302, 'five seconds of lag advances at most 50ms');
  assert.equal(actor.dataset.frame, '0', 'lag does not fast-forward sprite animation');
  run.step(4990);
  close(Number(actor.dataset.x), 302, 'negative elapsed time contributes no movement');
});

test('walkers turn at the stage edge, translate the button, and keep sprite and tack crops aligned', t => {
  const actor = animal('horse', {x:487.9}), run = clock(t, [actor]);
  run.step(0);
  run.step(16);
  assert.equal(actor.dataset.dir, '3');
  assert.equal(actor.sprite.style.transform, 'scaleX(-1)');
  run.to(300);
  assert.ok(Number(actor.dataset.x) < 487.9);
  assert.ok(Number(actor.dataset.x) + 64 <= 552);
  assert.equal(actor.style.left, '487.9px', 'layout origin stays fixed');
  assert.match(actor.style.transform, /^translate\(/);
  assert.equal(actor.sprite.style.transform, 'scaleX(-1)', 'translation does not replace sprite facing');
  for (const layer of actor.tack) assert.equal(layer.style.backgroundPosition, actor.sprite.style.backgroundPosition);
  assert.equal(actor.sprite.style.width, '64px');
});

test('click feedback is immediate, keeps the carrot for 220ms, and suppresses movement', t => {
  const timers = [];
  t.mock.method(globalThis, 'setTimeout', callback => { timers.push(callback); return timers.length; });
  const horse = animal(), small = animal('small'), run = clock(t, [horse, small]);
  run.step(0);
  reactRanchActor(horse);
  reactRanchActor(small);
  assert.equal(horse.dataset.pose, 'graze');
  assert.equal(horse.dataset.hold, '10');
  assert.equal(small.dataset.hold, '8');
  assert.equal(horse.sprite.style.backgroundPosition, '-320px -192px');
  assert.equal(horse.pops[0].textContent, '🥕♥');
  assert.equal(small.pops[0].textContent, '♥');
  run.to(219);
  assert.equal(horse.sprite.style.backgroundPosition, '-320px -192px');
  assert.equal(horse.dataset.x, '300');
  run.to(220);
  assert.equal(horse.sprite.style.backgroundPosition, '-64px -192px');
  for (const layer of horse.tack) assert.equal(layer.style.backgroundPosition, horse.sprite.style.backgroundPosition);
  reactRanchActor(horse);
  assert.equal(horse.pops[0].removed, true, 'another click replaces the old bubble');
  assert.equal(horse.pops.filter(pop => !pop.removed).length, 1);
  for (const expire of timers) expire();
  assert.ok(horse.pops.every(pop => pop.removed));
});

test('one loop per document can be stopped and restarted without carrying elapsed time', t => {
  const actor = animal(), run = clock(t, [actor]);
  assert.equal(startRanchPasture(run.doc), run.stop);
  assert.equal(run.queued.size, 1);
  run.step(0);
  run.step(16);
  const before = Number(actor.dataset.x);
  run.stop();
  assert.equal(run.queued.size, 0);
  const stopAgain = startRanchPasture(run.doc);
  t.after(() => stopAgain());
  assert.equal(run.queued.size, 1);
  run.step(5000);
  close(Number(actor.dataset.x), before, 'restart baseline cannot inherit stale elapsed time');
  run.step(5016);
  close(Number(actor.dataset.x) - before, 0.64, 'restarted loop advances normally');
});

test('appearance updates preserve a moving actor’s position and fractional animation time', t => {
  const old = animal('horse', {id:'same-horse'}), run = clock(t, [old]);
  run.step(0);
  run.to(100);
  const replacement = animal('horse', {id:'same-horse', sig:'new-saddle'});
  replacement.ownerDocument = run.doc;
  const next = stageOf([replacement]);
  assert.equal(syncRanchStage(run.stage, next), true);
  assert.equal(run.stage.children[0], replacement);
  assert.equal(replacement.dataset.x, old.dataset.x);
  assert.equal(replacement.style.transform, old.style.transform);
  run.to(124);
  assert.equal(replacement.dataset.frame, '0');
  run.to(125);
  assert.equal(replacement.dataset.frame, '1', 'sprite cadence survives replacement at 100ms');
  close(Number(replacement.dataset.x), 305, 'movement continues through appearance changes');
  for (const layer of replacement.tack) assert.equal(layer.style.backgroundPosition, replacement.sprite.style.backgroundPosition);
});
