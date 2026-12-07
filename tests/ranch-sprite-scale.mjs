import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {animalStatus} from '../dist/game/ranch.js';
import {DAY_MIN, RANCH_ALL_BREEDS, RANCH_SPECIES, RANCH_SPECIES_LIST, RANCH_SPRITE_TYPES} from '../dist/game/ranch-data.js';
import {ranchSprite, ranchView, startRanchPasture} from '../dist/ui/ranch.js';

const LARGE_SPECIES = ['cow', 'sheep', 'goat', 'pig', 'ostrich', 'horse'];
const ASSETS = new URL('../dist/assets/ranch/', import.meta.url);
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/gu)].map(match => [match[1], match[2]]));
const styles = value => Object.fromEntries(value.split(';').filter(Boolean).map(part => {
  const colon = part.indexOf(':');
  return [part.slice(0, colon), part.slice(colon + 1)];
}));
const sprites = html => [...html.matchAll(/<span class="ranch-sprite"[^>]*>/gu)].map(([tag]) => {
  const attrs = attributes(tag);
  return {px:Number(attrs['data-px']), css:styles(attrs.style)};
});
const overlays = html => [...html.matchAll(/<span class="ranch-tack"[^>]*>/gu)].map(([tag]) => styles(attributes(tag).style));
const blocks = (html, kind, className) => [...html.matchAll(new RegExp('<' + kind + '\\b[^>]*\\bclass="[^"]*\\b' + className + '\\b[^"]*"[\\s\\S]*?</' + kind + '>', 'gu'))].map(([block]) => block);

function pngSize(sheet) {
  const bytes = readFileSync(new URL(sheet + '.png', ASSETS));
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', sheet + ' PNG signature');
  assert.equal(bytes.toString('ascii', 12, 16), 'IHDR', sheet + ' header');
  return {width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20)};
}

function assertFrame(sprite, spec, size) {
  assert.ok(sprite);
  assert.equal(sprite.px, size);
  assert.equal(sprite.css.width, size + 'px');
  assert.equal(sprite.css.height, size + 'px');
  assert.equal(sprite.css['background-size'], `${size * spec.cols}px ${size * spec.rows}px`);
  assert.equal(sprite.css['image-rendering'], 'pixelated');
  assert.ok(Number.isInteger(size / spec.frame), 'native pixels use an integer scale');
}

function fixture() {
  const state = createGame({name:'목장 배율 검수', sheet:{level:'30'}});
  state.id = 'ranch-sprite-scale-slot';
  state.place = 'tower0';
  const floors = Array.from({length:22}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:21, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 20), observedFloors:floors.slice(1).filter(floor => floor <= 20), hornObserved:true});
  state.tower.cats.signs = catSignFloors(state.id);
  state.clock = {...state.clock, elapsedMinutes:10 * DAY_MIN};
  const ranch = state.tower.yard.ranch;
  ranch.builds = {coop:3, barn:3, stable:3};
  ranch.animals = RANCH_SPECIES_LIST.map(species => {
    const breed = RANCH_ALL_BREEDS.find(row => row.species === species.id);
    return {uid:'scale-' + species.id, species:species.id, breed:breed.id, name:'배율검수', nameCustom:true,
      bornAt:0, lastProduceAt:state.clock.elapsedMinutes, boost:0, fedDay:-1,
      ...(species.id === 'horse' ? {tack:{bridle:true, saddle:true}} : {})};
  });
  ranch.codex = RANCH_ALL_BREEDS.map(breed => breed.species + '/' + breed.id);
  validateRecord(state);
  return state;
}

function actor(html, uid) {
  return blocks(html, 'button', 'ranch-actor').find(block => block.includes(`data-ranch-actor="${uid}"`));
}
const card = html => blocks(html, 'section', 'ranch-hero')[0];

test('all 122 breeds, babies, sheared coats and tack PNGs match their declared native sheet geometry', t => {
  assert.equal(RANCH_ALL_BREEDS.length, 122);
  const checked = new Set();
  for (const breed of RANCH_ALL_BREEDS) {
    const spec = RANCH_SPRITE_TYPES[RANCH_SPECIES[breed.species].sprite];
    for (const kind of ['sheet', 'baby', 'sheared']) {
      const sheet = breed[kind];
      if (!sheet) continue;
      assert.deepEqual(pngSize(sheet), {width:spec.frame * spec.cols, height:spec.frame * spec.rows}, sheet);
      checked.add(sheet);
    }
  }
  const horse = RANCH_SPRITE_TYPES.horse;
  for (const tack of ['Bridle', 'Saddle']) assert.deepEqual(pngSize('horse/Tack/' + tack),
    {width:horse.frame * horse.cols, height:horse.frame * horse.rows});
  t.diagnostic(`${checked.size} distinct breed/age/coat sheets and 2 tack overlays checked`);
});

test('all six large species render at exactly twice native resolution on the map and selected card', () => {
  const state = fixture();
  for (const species of LARGE_SPECIES) {
    const uid = 'scale-' + species, spec = RANCH_SPRITE_TYPES[RANCH_SPECIES[species].sprite];
    const html = ranchView(state, {selected:uid, facility:RANCH_SPECIES[species].facility});
    const map = actor(html, uid), opening = attributes(map.slice(0, map.indexOf('>') + 1));
    assert.equal(spec.frame, 32);
    assert.equal(spec.display, 64);
    assert.equal(opening['data-size'], '64');
    assertFrame(sprites(map)[0], spec, 64);
    assertFrame(sprites(card(html))[0], spec, 64);
  }
});

test('horse tack overlays use the horse’s exact map, card and list crop scale', () => {
  const state = fixture(), html = ranchView(state, {selected:'scale-horse', facility:'stable'});
  const tile = blocks(html, 'button', 'ranch-tile').find(block => block.includes('data-id="scale-horse"'));
  for (const [block, size] of [[actor(html, 'scale-horse'), 64], [card(html), 64], [tile, 32]]) {
    const base = sprites(block)[0], tack = overlays(block);
    assertFrame(base, RANCH_SPRITE_TYPES.horse, size);
    assert.equal(tack.length, 2);
    for (const layer of tack) {
      assert.equal(layer.inset, '0');
      assert.equal(layer['background-size'], base.css['background-size']);
      assert.equal(layer['background-position'], base.css['background-position']);
      assert.equal(layer['image-rendering'], 'pixelated');
    }
  }
});

test('baby and sheared large sheets keep two-times scale while small selected cards retain three-times scale', () => {
  const state = fixture();
  for (const animal of state.tower.yard.ranch.animals) {
    const breed = RANCH_ALL_BREEDS.find(row => row.species === animal.species && row.id === animal.breed);
    if (breed.baby) animal.bornAt = state.clock.elapsedMinutes;
    const status = animalStatus(state, animal), spec = RANCH_SPRITE_TYPES[status.spriteType];
    const html = ranchView(state, {selected:animal.uid, facility:RANCH_SPECIES[animal.species].facility});
    assertFrame(sprites(actor(html, animal.uid))[0], spec, spec.frame * 2);
    assertFrame(sprites(card(html))[0], spec, spec.frame === 32 ? 64 : 48);
    if (breed.baby) assert.ok(sprites(card(html))[0].css['background-image'].includes(breed.baby + '.png'));
  }
  const sheep = state.tower.yard.ranch.animals.find(animal => animal.species === 'sheep');
  sheep.bornAt = 0;
  sheep.shearedAt = state.clock.elapsedMinutes;
  const breed = RANCH_ALL_BREEDS.find(row => row.species === 'sheep' && row.id === sheep.breed);
  const html = ranchView(state, {selected:sheep.uid, facility:'barn'});
  assert.equal(animalStatus(state, sheep).sheared, true);
  assert.ok(sprites(card(html))[0].css['background-image'].includes(breed.sheared + '.png'));
  assertFrame(sprites(card(html))[0], RANCH_SPRITE_TYPES.barn, 64);
});

test('every species uses integer native-pixel scaling in the list and complete breed codex', () => {
  const state = fixture(), list = ['coop', 'barn', 'stable']
    .flatMap(facility => blocks(ranchView(state, {facility}), 'button', 'ranch-tile'));
  assert.equal(list.length, RANCH_SPECIES_LIST.length);
  for (const species of RANCH_SPECIES_LIST) {
    const spec = RANCH_SPRITE_TYPES[species.sprite];
    const tile = list.find(block => block.includes(`data-id="scale-${species.id}"`));
    assertFrame(sprites(tile)[0], spec, 32);
    const html = ranchView(state, {sub:'codex', codexSpecies:species.id, facility:species.facility});
    const cards = blocks(html, 'li', 'ranch-breed');
    assert.equal(cards.length, RANCH_ALL_BREEDS.filter(breed => breed.species === species.id).length);
    for (const breedCard of cards) assertFrame(sprites(breedCard)[0], spec, 32);
  }
});

test('left-facing sprites retain frame size and live 64px walkers turn back before crossing the 552px stage', t => {
  for (const type of ['barn', 'horse']) {
    const spec = RANCH_SPRITE_TYPES[type], sheet = type === 'horse' ? 'horse/DappleGrey' : 'sheep/Balwen';
    const right = sprites(ranchSprite(sheet, type, {row:1, col:2}))[0];
    const left = sprites(ranchSprite(sheet, type, {row:1, col:2, flip:true}))[0];
    assertFrame(left, spec, 64);
    assert.equal(left.css.transform, 'scaleX(-1)');
    const {transform, ...leftGeometry} = left.css;
    assert.deepEqual(leftGeometry, right.css);
  }
  const actors = ['barn', 'horse'].map(type => {
    // The next time-based step would put the frame just past the right edge.
    const x = 487.9, spec = RANCH_SPRITE_TYPES[type];
    const tack = type === 'horse' ? [{style:{}}, {style:{}}] : [];
    const sprite = {dataset:{px:'64'}, style:{width:'64px', height:'64px', backgroundSize:`${64 * spec.cols}px ${64 * spec.rows}px`},
      querySelectorAll:() => tack};
    return {dataset:{spriteType:type, swim:'0', size:'64', x:String(x), y:'180', frame:'0', pose:'walk', dir:'1', hold:'20'},
      style:{left:x + 'px', top:'180px', width:'64px', height:'64px'}, querySelector:() => sprite, sprite, tack};
  });
  const stage = {isConnected:true, querySelectorAll:() => actors};
  let tick;
  const doc = {hidden:false, querySelector:() => stage, defaultView:{
    requestAnimationFrame:callback => {tick = callback; return 1;},
    cancelAnimationFrame:() => {}, matchMedia:() => ({matches:false}),
  }};
  const stop = startRanchPasture(doc);
  t.after(() => stop());
  assert.equal(typeof tick, 'function');
  tick(0);
  tick(16);
  for (const actor of actors) {
    assert.equal(actor.dataset.dir, '3', 'an out-of-stage step turns left');
    assert.equal(actor.sprite.style.transform, 'scaleX(-1)');
  }
  for (let frame = 2; frame < 14; frame++) {
    tick(frame * 16);
    for (const actor of actors) {
      assert.ok(Number(actor.dataset.x) + 64 <= 552, 'the whole frame stays inside the stage');
      assert.equal(actor.sprite.style.width, '64px');
      assert.equal(actor.sprite.style.height, '64px');
      for (const tack of actor.tack) assert.equal(tack.style.backgroundPosition, actor.sprite.style.backgroundPosition);
    }
  }
});
