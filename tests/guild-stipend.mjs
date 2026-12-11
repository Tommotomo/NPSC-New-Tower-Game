import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {guildCounterView, guildStipend, validGuild} from '../dist/game/guild.js';
import {clearStipend} from '../dist/game/guild-data.js';
import {guildWindowView} from '../dist/ui/guild.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};

function climber(highest) {
  const s = createGame({name:'수당 시험', sheet:{level:'30', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  setLocation(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.exploredFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.observedFloors = Array.from({length:highest}, (_, i) => i+1);
  s.tower.hornObserved = true;
  s.tower.highestFloor = highest;
  for (let i = 1; i <= highest; i++) for (const list of [s.visited, s.discovered]) if (!list.includes('tower'+i)) list.push('tower'+i);
  validateRecord(s);
  return s;
}

test('공략 수당: 층 하나에 5 + 층÷2 동화, 구역 보스 층은 다섯 배', () => {
  assert.equal(clearStipend(1), 5);
  assert.equal(clearStipend(71), 40);
  assert.equal(clearStipend(80, true), 225);
  const zone = (from, to) => Array.from({length:to-from+1}, (_, i) => from+i).reduce((sum, floor) => sum + clearStipend(floor, floor % 10 === 0), 0);
  assert.equal(zone(1, 10), 115);
  assert.equal(zone(71, 80), 605);
  assert.equal(zone(191, 200), 1445);
});

test('공략 수당: 이미 공략한 층도 소급해 창구에서 한꺼번에 받고, 한 층에 한 번만 받는다', () => {
  const s = climber(70);
  const due = guildStipend(s);
  assert.equal(due.floors.length, 70);
  assert.deepEqual([due.from, due.to, due.paid], [1, 70, 0]);
  assert.equal(due.coins, 2275, '1~70층 일곱 구역: 115 + 185 + 255 + 325 + 395 + 465 + 535');
  assert.equal(guildCounterView(s).stipend.coins, 2275);

  const before = s.field.coins;
  const text = op(s, {type:'guild-stipend', id:'claim'});
  assert.match(text, /1~70층 사이 70개 층의 기록/u);
  assert.match(text, /공략 수당을 세어 내준다\. 은화 22닢 · 동화 75닢/u);
  assert.equal(s.field.coins, before + 2275);
  assert.equal(s.field.guild.stipend.paid.length, 70);
  assert.ok(validGuild(s.field.guild));
  assert.deepEqual(guildStipend(s).floors, []);
  assert.throws(() => op(s, {type:'guild-stipend', id:'claim'}), /받을 공략 수당이 없어/u);

  // 저장했다 불러와도 받은 층은 그대로다. 새로 공략한 층만 다시 쌓인다.
  const loaded = reload(s);
  assert.equal(guildStipend(loaded).coins, 0);
  loaded.tower.clearedFloors.push(71, 72);
  const next = guildStipend(loaded);
  assert.deepEqual(next.floors, [71, 72]);
  assert.equal(next.coins, 40 + 41);
  assert.equal(next.paid, 70);
});

test('공략 수당: 길드 지점 창구에서만 받는다', () => {
  const s = climber(12);
  setLocation(s, 'tower5');
  assert.throws(() => op(s, {type:'guild-stipend', id:'claim'}), /길드 지점 창구에서만/u);
  assert.equal(s.field.guild?.stipend, undefined);
});

test('공략 수당: 잘못된 장부는 저장 검사에서 걸린다', () => {
  const s = climber(12);
  op(s, {type:'guild-stipend', id:'claim'});
  const bad = paid => ({...s.field.guild, stipend:{paid}});
  assert.ok(!validGuild(bad([1, 1])));
  assert.ok(!validGuild(bad([0])));
  assert.ok(!validGuild(bad([201])));
  assert.ok(!validGuild({...s.field.guild, stipend:[]}));
});

test('공략 수당: 장부 갈피 맨 위에 받을 수당과 단추가 있고, 받을 것이 있으면 갈피에 점이 붙는다', () => {
  const s = climber(20);
  const view = guildWindowView(s, {tab:'ledger'});
  assert.match(view, /<h3 class="guild-sec">공략 수당<\/h3><div class="guild-switch is-on"><span><b>받을 수당 · <span class="ds-currency tower-money">.*은<\/span><b>3<\/b>.*<\/b><small>1~20층 사이 20개 층의 공략 기록/u);
  assert.match(view, /data-command="guild-stipend" data-id="claim"/u);
  assert.match(view, /data-id="ledger"[^>]*><span class="ds-tab__label">장부<\/span><span class="ds-badge ds-badge--dot guild-tab-due" role="img" aria-label="받을 공략 수당이 있다"><\/span><\/button>/u);
  assert.ok(view.indexOf('공략 수당') < view.indexOf('행선지 적기'));
  op(s, {type:'guild-stipend', id:'claim'});
  const after = guildWindowView(s, {tab:'ledger'});
  assert.match(after, /<b>받을 수당 없음<\/b><small>층을 새로 공략하면 장부에 쌓인다 · 한 층에 한 번 · 지금까지 20개 층분 수령<\/small>/u);
  assert.match(after, /data-command="guild-stipend" data-id="claim"[^>]* disabled/u);
  assert.ok(!after.includes('guild-tab-due'));
});
