import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {dismantleResult, dismantleView} from '../dist/game/floor-dismantle.js';
import {LAB_PROJECTS} from '../dist/game/lab-data.js';
import {guildPurchaseView} from '../dist/game/guild-purchase.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';

const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};
const R = floor => 'floor-reward.' + floor;
function climber(highest, items = {}) {
  const s = createGame({name:'분해 시험', sheet:{level:'30', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  setLocation(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.exploredFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.observedFloors = Array.from({length:highest}, (_, i) => i+1);
  s.tower.hornObserved = true;
  s.tower.highestFloor = highest;
  for (let i = 1; i <= highest; i++) for (const list of [s.visited, s.discovered]) if (!list.includes('tower'+i)) list.push('tower'+i);
  Object.assign(s.items, items);
  validateRecord(s);
  return s;
}
// 연구실 장비 과제의 본보기가 아닌 층 보상을 구역에서 하나 고른다.
const specimens = new Set(LAB_PROJECTS.filter(project => project.kind === 'gear').flatMap(project => project.needs.flatMap(need => need.ids)));
const plainIn = (from, to) => { for (let f = from; f <= to; f++) if (dismantleResult(R(f)) && !specimens.has(R(f))) return f; throw Error('없음'); };
const specimenIn = (from, to) => { for (let f = from; f <= to; f++) if (specimens.has(R(f)) && dismantleResult(R(f))) return f; throw Error('없음'); };

test('층 보상 분해: 층 보상마다 그 구역의 지역 재료 하나가 정해져 있다', () => {
  createGame({name:'자료 불러오기'});
  for (const floor of [1, 16, 51, 64, 77, 195]) {
    const found = dismantleResult(R(floor));
    assert.ok(found, floor + '층');
    assert.equal(found.material.zoneId, found.item.zoneId);
    assert.equal(found.material.kind, '지역 재료');
    assert.equal(found.material.id, 'loot.' + found.item.zoneId + '.' + (floor % 2 === 1 ? 2 : 1), '홀수 층은 둘째, 짝수 층은 첫째 재료');
    assert.equal(dismantleResult(R(floor)).material.id, found.material.id);
  }
  for (const id of [R(10), R(80), R(0), 'loot.Z03.1', 'loot.Z03.3', 'item.field.potion', R(999)]) assert.equal(dismantleResult(id), null, id);
});

test('층 보상 분해: 구역을 두 번 넘어간 층 보상만 대장간에서 분해한다', () => {
  const far = plainIn(51, 59), near = plainIn(61, 69), here = plainIn(71, 79), lab = specimenIn(41, 59);
  const s = climber(80, {[R(far)]:1, [R(near)]:1, [R(here)]:1, [R(lab)]:1});
  const view = dismantleView(s);
  assert.equal(view.open, true, '문턱도시에는 길드 대장간이 있다');
  assert.deepEqual(view.ready.map(row => row.id), [R(far)]);
  const why = Object.fromEntries(view.locked.map(row => [row.id, row.why]));
  assert.deepEqual(why[R(near)], {tag:'이웃 구역에서 아직 쓴다', hint:'81층에 오르면 분해할 수 있다'});
  assert.deepEqual(why[R(here)], {tag:'지금 구역의 것', hint:'91층에 오르면 분해할 수 있다'});
  assert.match(why[R(lab)].tag, /^연구 본보기 · 「.+」$/u);
  assert.equal(why[R(lab)].hint, '연구를 마치면 분해할 수 있다');
  const row = view.ready[0];
  const material = row.result.id;
  assert.equal(row.sellPrice, Math.floor((10 + Math.floor(far * 1.5)) / 2));
  assert.equal(row.resultSellPrice, 34);
  assert.equal(row.materials.length, 2);
  assert.ok(row.uses.length >= 1 && row.uses.every(use => use.ingredients.some(line => line.startsWith(row.result.name))), '재료가 쓰이는 연구실 제작법을 함께 보여 준다');
  const coins = s.field.coins;
  const text = op(s, {type:'floor-dismantle', id:R(far)});
  assert.match(text, new RegExp('대장간 모루에 「' + row.name + '」을 올렸다.*' + row.result.name + ' ×1 획득', 'u'));
  assert.equal(s.items[R(far)], undefined);
  assert.equal(s.items[material], 1);
  assert.equal(s.field.coins, coins, '수수료는 없다');
  assert.deepEqual(s.log.at(-1).floorDismantle, {id:R(far), result:material});
  assert.throws(() => op(s, {type:'floor-dismantle', id:R(far)}), /분해할 층 보상을 다시 골라 줘/u);
  assert.throws(() => op(s, {type:'floor-dismantle', id:R(near)}), /아직 분해할 수 없어\. 이웃 구역에서 아직 쓴다 · 81층에 오르면 분해할 수 있다\./u);
  assert.throws(() => op(s, {type:'floor-dismantle', id:R(lab)}), /연구 본보기/u);
  assert.throws(() => op(s, {type:'floor-dismantle', id:'loot.Z01.1'}), /분해할 층 보상을 다시 골라 줘/u);
  assert.ok(restoreRecord(JSON.parse(JSON.stringify(s))));
});

test('층 보상 분해: 연구를 마친 본보기는 풀리고, 대장간이 없는 곳에서는 할 수 없다', () => {
  const lab = specimenIn(41, 59);
  const s = climber(80, {[R(lab)]:2});
  const project = LAB_PROJECTS.find(entry => entry.kind === 'gear' && entry.needs.some(need => need.ids.includes(R(lab))));
  s.tower.yard = {...(s.tower.yard || {}), lab:{...(s.tower.yard?.lab || {}), done:[project.id], task:null}};
  const ready = dismantleView(s).ready;
  assert.deepEqual(ready.map(row => [row.id, row.owned]), [[R(lab), 2]]);
  setLocation(s, 'forestEntrance');
  assert.equal(dismantleView(s).open, false);
  assert.equal(fieldView(s).dismantle, null);
  assert.throws(() => performFieldAction(s, {type:'floor-dismantle', id:R(lab), expectedRevision:s.field.revision}), /대장간이 있는 도시에서/u);
});

test('층 보상 분해 화면: 대장간 도시의 제작·강화 갈피에 「분해」 거르개와 목록 · 상세가 붙는다', () => {
  const far = plainIn(51, 59), low = plainIn(11, 19), near = plainIn(61, 69);
  const s = climber(80, {[R(far)]:1, [R(low)]:2, [R(near)]:1});
  const model = fieldView(s).dismantle;
  const [top, second] = model.ready;
  assert.deepEqual(model.ready.map(row => row.id), [R(far), R(low)], '높은 층부터 늘어놓는다');
  const all = fieldKitPanel(s, 'craft', {category:'all'});
  assert.match(all, /data-act="kit-category" data-id="dismantle" aria-pressed="false"><span>분해<\/span><b class="dossier-mono">2<\/b>/u);
  assert.match(all, /class="kit-dismantle-entry" data-act="kit-category" data-id="dismantle"><span>이웃 구역을 벗어난 층 보상 2종을 분해할 수 있다<\/span><b>분해 목록 보기<\/b>/u);
  assert.ok(!all.includes('kit-dismantle-list'), '「전체」에서는 들어가는 줄만 둔다');
  const pane = fieldKitPanel(s, 'craft', {category:'dismantle'});
  assert.match(pane, /<span>분해할 수 있는 층 보상<\/span><b class="dossier-mono">2종<\/b>.*<small>이웃 구역을 벗어나 현장에서 더 쓸 수 없는 것<\/small>/su);
  assert.equal((pane.match(/data-act="kit-dismantle-pick"/gu) || []).length, 2);
  assert.match(pane, new RegExp('class="kit-dismantle-row is-selected" data-act="kit-dismantle-pick" data-id="' + R(far).replace('.', '\\.') + '" aria-pressed="true"', 'u'), '고른 것이 없으면 맨 위를 펼친다');
  assert.match(pane, new RegExp('<strong>' + top.name + '</strong><small class="dossier-mono">' + far + '층 · ' + top.zoneName + ' · 가진 것 1</small>', 'u'));
  assert.match(pane, new RegExp('<span class="kit-dismantle-out">→ <b>' + top.result.name + '</b> 1개</span>', 'u'));
  assert.match(pane, /<span>아직 분해할 수 없는 것<\/span><b class="dossier-mono">1종<\/b>/u);
  assert.match(pane, /<span class="kit-dismantle-why">이웃 구역에서 아직 쓴다<br>81층에 오르면 분해할 수 있다<\/span>/u);
  assert.match(pane, new RegExp('<h4>「' + top.name + '」</h4>', 'u'));
  assert.match(pane, /<dt>팔 때의 값<\/dt><dd>층 보상 동화 \d+닢 · 재료 동화 34닢<\/dd>/u);
  assert.match(pane, /<span>분해 · \d+층 .+ · 수수료 없음<\/span>/u);
  assert.match(pane, /분해하면 층 보상은 사라진다\. 팔 때의 값은 분해하는 쪽이 낮다\./u);
  assert.match(pane, new RegExp('data-command="floor-dismantle" data-id="' + R(far).replace('.', '\\.') + '" data-revision="\\d+">', 'u'));
  const picked = fieldKitPanel(s, 'craft', {category:'dismantle', dismantlePick:R(low)});
  assert.match(picked, new RegExp('<h4>「' + second.name + '」</h4>', 'u'));
  // 길드가 이번 이레에 사들이는 층 보상에는 수매 표시가 붙는다.
  const t = climber(80);
  const bought = guildPurchaseView(t).offers.find(offer => offer.kind === '층 완료 보상');
  t.items[bought.id] = 1;
  assert.match(fieldKitPanel(t, 'craft', {category:'dismantle'}), /<span class="kit-dismantle-tag">길드 수매 중 · /u);
  // 대장간이 없는 곳에서는 거르개가 없다.
  setLocation(s, 'forestEntrance');
  assert.ok(!fieldKitPanel(s, 'craft', {category:'dismantle'}).includes('data-id="dismantle"'));
  const css = readFileSync(new URL('../dist/ui/field-kit.css', import.meta.url), 'utf8');
  assert.match(css, /\.field-kit \.kit-dismantle-row\.is-locked \{ border-style: dashed; \}/u);
});
