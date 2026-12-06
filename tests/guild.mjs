import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {syncMailState, visibleInbox} from '../dist/game/mail.js';
import {retreatOutcome} from '../dist/game/expedition-combat.js';
import {districtsOf} from '../dist/game/districts.js';
import {
  currentGuildBranch, guildCounterView, guildGreeting, guildPinNotice, guildRescueBoard, rescueRouteEffect, validGuild,
} from '../dist/game/guild.js';
import {GUILD_BRANCHES, RESCUE_KINDS, rescueCoins} from '../dist/game/guild-data.js';
import {guildSceneBanners, guildSceneButton, guildWindowView} from '../dist/ui/guild.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};

function climber(highest = 40, name = '구조자') {
  const s = createGame({name, sheet:{level:'30', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  setLocation(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.exploredFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length:highest+1}, (_, i) => i);
  s.tower.observedFloors = Array.from({length:highest}, (_, i) => i+1);
  s.tower.hornObserved = true;
  s.tower.highestFloor = highest;
  for (let i = 1; i <= highest; i++) for (const list of [s.visited, s.discovered]) if (!list.includes('tower'+i)) list.push('tower'+i);
  for (const town of ['bellgate','redforge','sailport','floodgarden','fourways']) for (const list of [s.visited, s.discovered]) if (!list.includes(town)) list.push(town);
  validateRecord(s);
  return s;
}

function atBranch(s, branchId) {
  const branch = GUILD_BRANCHES.find(entry => entry.id === branchId);
  setLocation(s, branch.place);
  if (branch.district) s.tower.district = branch.district;
}

function walkRescue(s, pick = view => view.choices[0].key) {
  const lines = [];
  for (let i = 0; i < 4; i++) {
    let view = guildRescueBoard(s).active;
    if (view.nextStep === 1) atBranch(s, view.branch);
    else if (view.nextStep < 4) setLocation(s, 'tower'+view.floor);
    else setLocation(s, view.handoff === 'sanatorium' ? 'tower38' : 'tower0');
    view = guildRescueBoard(s).active;
    assert.ok(view.here, view.where);
    lines.push(op(s, {type:'guild-rescue-step', id:view.id, choice:pick(view)}));
  }
  return lines;
}

test('길드 지점은 본부 한 곳, 네 도시 지부, 네갈래 출장소이고 지부는 그 도시의 구역이다', () => {
  assert.deepEqual(GUILD_BRANCHES.map(b => b.grade), ['본부','지부','지부','지부','지부','출장소']);
  for (const town of ['bellgate','redforge','sailport','floodgarden']) {
    assert.deepEqual(districtsOf(town).map(d => d.id), [town+'.guild']);
  }
  const s = climber();
  assert.equal(currentGuildBranch(s)?.id, 'hq');
  setLocation(s, 'sailport');
  assert.equal(currentGuildBranch(s), null, '어귀에서는 지부 창구가 아니다');
  assert.equal(guildSceneButton(s), '');
  s.tower.district = 'sailport.guild';
  assert.equal(currentGuildBranch(s)?.id, 'sailport');
  assert.match(guildSceneButton(s), /길드 창구/);
  setLocation(s, 'fourways');
  s.tower.district = 'fourways.guildpost';
  assert.equal(currentGuildBranch(s)?.id, 'fourways');
});

test('조난 종류마다 짝이 있고, 고를 수 있는 층이 실제 탑 자료에 있다', () => {
  for (const kind of RESCUE_KINDS) {
    assert.ok(kind.partners.length >= 1, kind.id);
    assert.ok(kind.search.length >= 2 && kind.carry.length >= 2, kind.id);
    assert.ok([...kind.search, ...kind.carry].some(option => option.talk), kind.id+'에는 짝에게 말을 거는 고를 거리가 있다');
  }
  assert.equal(rescueCoins(10), 13);
  assert.equal(rescueCoins(50), 23);
  assert.equal(rescueCoins(100), 35);
});

test('등반패 도장은 지점마다 한 번, 저장을 다시 읽어도 남는다', () => {
  const s = climber();
  assert.match(op(s, {type:'guild-register', id:'hq'}), /도장/);
  assert.throws(() => op(s, {type:'guild-register', id:'hq'}), /이미/);
  atBranch(s, 'bellgate');
  op(s, {type:'guild-register', id:'bellgate'});
  const r = reload(s);
  assert.deepEqual(r.field.guild.stamps, ['hq','bellgate']);
  assert.equal(guildCounterView(r).stamps.filter(stamp => stamp.done).length, 2);
});

test('구조 명부는 10층 이상 공략해야 오르고, 붉은 핀을 뽑아 네 단계를 마치면 한 번 정산된다', () => {
  const low = climber(8, '초행자');
  assert.throws(() => op(low, {type:'guild-enroll', id:'on'}), /10층/);

  const s = climber(40);
  op(s, {type:'guild-enroll', id:'on'});
  const board = guildRescueBoard(s);
  assert.ok(board.pin, '등록한 날 첫 붉은 핀이 꽂힌다');
  assert.equal(board.pin.named, null, '처음 핀은 장부의 낯선 이름이다');
  assert.ok(guildPinNotice(s));
  const before = earnedXp(s), coins = s.field.coins;
  op(s, {type:'guild-rescue-accept', id:board.pin.id});
  const active = guildRescueBoard(s).active;
  assert.equal(active.nextStep, 1);
  // 장부는 그 지점에서만 본다.
  setLocation(s, 'tower'+active.floor);
  assert.throws(() => op(s, {type:'guild-rescue-step', id:active.id, choice:'ledger'}), /에서 이어 갈 수 있어/);

  const lines = walkRescue(s);
  assert.match(lines[0], /^장부/);
  assert.match(lines[1], /^찾기/);
  assert.match(lines[2], /^데려오기/);
  assert.match(lines[3], /^인계.*원정 \+100 XP/);
  assert.equal(guildRescueBoard(s).active, null);
  assert.equal(earnedXp(s) - before, 100);
  assert.equal(s.field.coins - coins, rescueCoins(active.floor));
  if (!active.solo) assert.equal(characterAffinities(s).get(active.partner)?.score >= 3, true, '처음 짝은 호감도 +3');
  assert.equal(guildRescueBoard(s).pin, null, '같은 핀은 다시 꽂히지 않는다');

  const r = reload(s);
  assert.ok(validGuild(r.field.guild));
  const view = guildCounterView(r);
  assert.equal(view.saved.length, 1);
  assert.equal(view.saved[0].name, active.person.name);
  assert.equal(earnedXp(r), earnedXp(s));
});

test('구한 사람은 출신 마을에서 한 번 인사하며 특산품을 건네고, 사흘 뒤 편지가 온다', () => {
  const s = climber(40, '인사받는이');
  op(s, {type:'guild-enroll', id:'on'});
  op(s, {type:'guild-rescue-accept', id:guildRescueBoard(s).pin.id});
  const person = guildRescueBoard(s).active.person;
  walkRescue(s);
  setLocation(s, person.origin);
  const greeting = guildGreeting(s);
  assert.equal(greeting?.name, person.name);
  assert.match(guildSceneBanners(s), /인사를 받는다/);
  const gift = greeting.gift;
  const had = s.items[gift] || 0;
  op(s, {type:'guild-greet', id:greeting.id});
  assert.equal((s.items[gift] || 0) - had, 1);
  assert.equal(guildGreeting(s), null, '인사는 한 번');

  advanceWorldClock(s, 3 * 1440 + 30);
  syncMailState(s);
  const letters = visibleInbox(s).filter(entry => entry.cause?.startsWith('guild-rescue:'));
  assert.equal(letters.length, 1);
  assert.equal(letters[0].from, person.name);
  syncMailState(s);
  assert.equal(visibleInbox(s).filter(entry => entry.cause?.startsWith('guild-rescue:')).length, 1, '구조 한 건에 한 통');
});

test('그 층을 둘째 길로 풀었으면 들것 길이 30분 짧아진다', () => {
  const s = climber(40);
  s.tower.routeBook = {version:1, evidence:{}, outcomes:{2:{routeId:'bypass', turn:1, bonus:false}, 3:{routeId:'combat', turn:1, bonus:true}}, zoneEffects:{}};
  const second = rescueRouteEffect(s, 2);
  assert.equal(second.minutes, -30);
  assert.match(second.line, /오소리/);
  assert.equal(rescueRouteEffect(s, 3).minutes, 30);
  assert.equal(rescueRouteEffect(s, 4).minutes, 15, '기록이 없으면 관찰하고 싸운 것으로 본다');
});

test('행선지를 적고 떠난 길에서 위기 철수하면 구조비가 절반이고, 다녀와야 귀환 도장을 받는다', () => {
  const s = climber(40);
  s.field.coins = 400;
  setLocation(s, 'tower12');
  const full = retreatOutcome(s, {maxHp:10, hp:0}, true).coinLoss;
  assert.equal(full, 40);
  setLocation(s, 'tower0');
  op(s, {type:'guild-route', id:'tower15', choice:'tomorrow'});
  assert.throws(() => op(s, {type:'guild-route-close', id:'stamp'}), /다녀온 뒤/);
  setLocation(s, 'tower12');
  const half = retreatOutcome(s, {maxHp:10, hp:0}, true);
  assert.equal(half.coinLoss, 20);
  assert.equal(half.routeHalf, true);
});

test('행선지 귀환 도장은 예정 안이면 도장, 넘기면 늦은 표시로 장부에 남는다', () => {
  const s = climber(40);
  op(s, {type:'guild-route', id:'tower15', choice:'tomorrow'});
  // 다녀온 영수증이 일지에 있어야 한다. 이동 영수증 대신 장면 한 줄을 남긴다.
  s.log.push({id:'walk', role:'system', text:'15층에 다녀왔다.', place:'tower15', turn:s.turn});
  assert.match(op(s, {type:'guild-route-close', id:'stamp'}), /예정 안에 돌아왔다/);
  assert.equal(guildCounterView(s).returns[0].action, 'stamp');
  op(s, {type:'guild-route', id:'tower10', choice:'morning'});
  s.log.push({id:'walk2', role:'system', text:'10층에 다녀왔다.', place:'tower10', turn:s.turn});
  advanceWorldClock(s, 2 * 1440);
  assert.match(op(s, {type:'guild-route-close', id:'stamp'}), /늦은 표시/);
});

test('길드 창구 창은 게시판·장부·회보 갈피를 그리고, 지점 밖에서는 안내만 한다', () => {
  const s = climber(40);
  op(s, {type:'guild-enroll', id:'on'});
  const board = guildWindowView(s, {tab:'board'});
  assert.match(board, /붉은 핀 뽑기/);
  assert.match(board, /data-act="guild-tab"/);
  const ledger = guildWindowView(s, {tab:'ledger'});
  assert.match(ledger, /적고 떠나기/);
  assert.match(ledger, /data-guild-form-host/);
  assert.match(ledger, /명부에서 내리기/);
  assert.match(guildWindowView(s, {tab:'gazette'}), /돌아온 이름/);
  setLocation(s, 'tower3');
  assert.match(guildWindowView(s), /길드 창구는/);
});
