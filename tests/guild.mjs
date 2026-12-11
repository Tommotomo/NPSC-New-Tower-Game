import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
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
  currentGuildBranch, guildCounterView, guildGreeting, guildPinNotice, guildRescueBoard, performNarratedRescueStep, rescueLedgerBranch, rescueRouteEffect, rescueSpec, validGuild,
} from '../dist/game/guild.js';
import {GUILD_BRANCHES, RESCUE_KINDS, rescueCoins} from '../dist/game/guild-data.js';
import {guildSceneBanners, guildSceneButton, guildUnifiedActions, guildWindowTitle, guildWindowView, rescueActions} from '../dist/ui/guild.js';
import {sceneActionCards, sceneArtwork} from '../dist/ui/views.js';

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

test('길드 지점은 본부 한 곳, 네 도시 지부, 네갈래 출장소이고 별도 구역 이동 없이 마을에서 바로 연다', () => {
  assert.deepEqual(GUILD_BRANCHES.map(b => b.grade), ['본부','지부','지부','지부','지부','출장소']);
  for (const town of ['bellgate','redforge','sailport','floodgarden']) {
    assert.deepEqual(districtsOf(town), [], town + '에는 길드 곁방 구역이 없어야 한다');
  }
  const s = climber();
  assert.equal(currentGuildBranch(s)?.id, 'hq');
  assert.match(guildSceneButton(s), /길드 게시판/);
  assert.match(guildSceneButton(s), /data-guild-tab="board"/);
  for (const [place, branchId] of [['bellgate','bellgate'],['redforge','redforge'],['sailport','sailport'],['floodgarden','floodgarden'],['fourways','fourways']]) {
    setLocation(s, place);
    assert.equal(currentGuildBranch(s)?.id, branchId, place + '에서 바로 길드 지점에 연결된다');
    assert.match(guildSceneButton(s), /길드 게시판/);
  }
  // 롤플레이 박스 좌측 상단(.linked-actions) 맨 앞에 길드 게시판이 고정된다.
  setLocation(s, 'sailport');
  assert.match(sceneArtwork(s), /<div class="linked-actions"[^>]*><button[^>]*class="[^"]*\bguild-open\b[^"]*"[^>]*data-id="guild" data-guild-tab="board"[^>]*>[\s\S]*?길드 게시판/);
  // 구버전 세이브의 *.guild 구역 ID도 저장 검증을 통과한다.
  s.tower.district = 'sailport.guild';
  validateRecord(s);
  setLocation(s, 'orchardfold');
  assert.equal(currentGuildBranch(s), null, '길드가 없는 마을에서는 길드 단추가 없다');
  assert.equal(guildSceneButton(s), '');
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

test('다른 지점의 구조 짝이 있어도 실제 접수한 지점에서 장부를 읽는다', () => {
  const s = climber();
  s.id = 'guild-branch-1';
  atBranch(s, 'sailport');
  op(s, {type:'guild-enroll', id:'on'});
  const pin = guildRescueBoard(s).pin;
  assert.equal(rescueSpec(s, pin.startDay).branch, 'redforge', '구조 짝의 원래 단골 지점');
  assert.equal(pin.branch, 'sailport', '게시판도 실제 장부를 볼 창구를 안내한다');
  const receiptText = op(s, {type:'guild-rescue-accept', id:pin.id});
  assert.match(receiptText, /돛나루/);
  assert.equal(s.field.guild.rescue.active.branch, 'sailport');
  assert.equal(s.log.at(-1).guildRescue.branch, 'sailport');
  const r = reload(s);
  assert.equal(guildRescueBoard(r).active.here, true);
  const before = r.clock.elapsedMinutes;
  op(r, {type:'guild-rescue-step', id:pin.id, choice:'ledger'});
  assert.equal(r.clock.elapsedMinutes-before, 15, '버튼으로 장부를 읽으면 원래 시간이 든다');
  assert.equal(guildRescueBoard(r).active.nextStep, 2);
});

test('예전 구조의 잘못된 지점은 접수 영수증으로 읽되 조회가 저장 상태를 바꾸지 않는다', () => {
  const s = climber();
  atBranch(s, 'sailport');
  op(s, {type:'guild-enroll', id:'on'});
  op(s, {type:'guild-rescue-accept', id:guildRescueBoard(s).pin.id});
  s.field.guild.rescue.active.branch = 'redforge';
  delete s.log.at(-1).guildRescue.branch;
  const r = reload(s);
  const before = structuredClone(r);
  const active = guildRescueBoard(r).active;
  assert.equal(active.branch, 'sailport');
  assert.equal(rescueLedgerBranch(r, r.field.guild.rescue.active).id, 'sailport');
  assert.equal(guildRescueBoard(r).active.here, true);
  assert.deepEqual(r, before, '반복 조회는 장부·시간·저장 원본을 변경하지 않는다');
  atBranch(r, 'redforge');
  assert.equal(guildRescueBoard(r).active.here, false);
  assert.throws(() => op(r, {type:'guild-rescue-step', id:active.id, choice:'ledger'}), /돛나루/);
  atBranch(r, 'sailport');
  op(r, {type:'guild-rescue-step', id:active.id, choice:'ledger'});
  assert.equal(guildRescueBoard(reload(r)).active.nextStep, 2);
});

test('장면에서 마친 구조 단계는 같은 정산을 사용하되 시간을 두 번 쓰지 않는다', () => {
  const s = climber();
  atBranch(s, 'sailport');
  op(s, {type:'guild-enroll', id:'on'});
  op(s, {type:'guild-rescue-accept', id:guildRescueBoard(s).pin.id});
  const active = guildRescueBoard(s).active;
  const coins = s.field.coins;
  for (let step = 1; step <= 4; step++) {
    if (step === 2 || step === 3) setLocation(s, 'tower'+active.floor);
    if (step === 4) setLocation(s, active.handoff === 'sanatorium' ? 'tower38' : 'tower0');
    const view = guildRescueBoard(s).active;
    const choice = step === 2 || step === 3 ? 'narrated' : view.choices[0].key;
    if (step === 2) assert.throws(() => op(s, {type:'guild-rescue-step', id:active.id, choice}), /고를 방식/);
    const before = s.clock.elapsedMinutes;
    const result = performNarratedRescueStep(s, {id:active.id, choice});
    assert.equal(s.clock.elapsedMinutes, before);
    assert.doesNotMatch(result.text, /\(\d+분\)$/u);
    assert.equal(result.extra.guildRescue.step, step);
    assert.equal(result.extra.guildRescue.choice, choice);
    assert.equal(result.extra.guildRescue.check, undefined, '자유 서술에 임의 능력 판정을 만들지 않는다');
    s.log.push({id:crypto.randomUUID(), role:'system', place:s.place, turn:s.turn, text:result.text,
      fieldAction:'guild-rescue-step', fieldId:active.id, ...result.extra});
  }
  assert.equal(guildRescueBoard(s).active, null);
  assert.equal(s.field.coins-coins, rescueCoins(active.floor));
  assert.equal(s.log.at(-1).guildRescue.carry, 'narrated');
  assert.throws(() => performNarratedRescueStep(s, {id:active.id, choice:'narrated'}), /맡은 구조/);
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

import {activeExpeditionView, expeditionPostings, guildPromptContext, pairNotes} from '../dist/game/guild-expedition.js';
import {STORY_EXPEDITIONS} from '../dist/game/guild-expedition-data.js';

function walkExpedition(s, pick = view => view.choices[0].key) {
  const lines = [];
  for (let i = 0; i < 3; i++) {
    let view = activeExpeditionView(s);
    if (!view) break;
    if (view.nextAct === 1) atBranch(s, view.branch);
    else {
      const story = STORY_EXPEDITIONS.find(entry => entry.id === view.id);
      setLocation(s, view.nextAct === 3 && story?.campPlace ? story.campPlace : 'tower'+view.floor);
    }
    view = activeExpeditionView(s);
    assert.ok(view.here, view.where);
    lines.push(op(s, {type:'guild-expedition-act', id:view.id, choice:pick(view)}));
  }
  return lines;
}

test('이야기 공고 36편은 대장·동행·세 막·결말 사이 기록과 기념품을 갖춘다', () => {
  assert.equal(STORY_EXPEDITIONS.length, 36);
  const seen = {id:new Set(), title:new Set(), keepsake:new Set(), pair:new Set()};
  for (const story of STORY_EXPEDITIONS) {
    assert.ok(story.leader && story.companion && story.check && story.fork.text, story.id);
    assert.ok(story.fork.options.length >= 2 && story.camp.options.length >= 2, story.id);
    assert.ok(story.camp.options.every(option => option.note && option.result && option.label), story.id);
    assert.ok(GUILD_BRANCHES.some(branch => branch.id === story.branch), story.id);
    // 2차 공고의 대장은 출발 점검을 하는 지점의 단골이다.
    if (story.no > 12) assert.ok(GUILD_BRANCHES.find(branch => branch.id === story.branch).regulars.some(([name]) => name === story.leader), story.id + ' 대장의 지점');
    // 갈림에서 고른 쪽마다 야영의 첫 문장이 있고, 선택지 이름이 붙어 있다.
    for (const option of story.fork.options) {
      assert.ok(story.camp.lead[option.key], story.id + ' 야영 첫 문장 ' + option.key);
      if (!story.fork.relay) assert.ok(option.label, story.id + ' 갈림 이름 ' + option.key);
    }
    assert.ok(!['모세', '카인', '명이한'].some(name => [story.leader, story.companion, ...(story.extras || [])].includes(name)), story.id + ' 원정에 나오지 않는 인물');
    for (const [key, value] of [['id', story.id], ['title', story.title], ['keepsake', story.keepsake.name], ['pair', [story.leader, story.companion].sort().join('·')]]) {
      assert.ok(!seen[key].has(value), '겹침 ' + key + ' ' + value);
      seen[key].add(value);
    }
  }
  assert.deepEqual(STORY_EXPEDITIONS.find(story => story.fork.relay).fork.options.map(option => option.key), ['same','soft','hold']);
});

test('이야기 공고에 합류해 세 막을 마치면 사이 기록이 남고 두 사람이 함께 있는 장면 문맥에 들어간다', () => {
  const s = climber(40, '합류자');
  const before = earnedXp(s), coins = s.field.coins;
  const postings = expeditionPostings(s);
  const story = postings.find(entry => entry.id === 'gx01');
  assert.ok(story, '노을쇠 협곡 원정 공고가 붙는다(21~30층 공략)');
  assert.ok(postings.some(entry => entry.kind === 'regular'), '지점 정기 공고도 붙는다');
  op(s, {type:'guild-expedition-join', id:'gx01'});
  assert.throws(() => op(s, {type:'guild-expedition-join', id:postings.find(entry => entry.kind === 'regular').id}), /먼저 마쳐/);
  const lines = walkExpedition(s, view => view.nextAct === 2 ? 'soft' : view.choices[0].key);
  assert.match(lines[0], /^출발 점검/);
  assert.match(lines[1], /^길 위의 갈림.*고리 자리를 먼저/);
  assert.match(lines[2], /^목적과 야영.*모닥불 곁에 자리를 하나 비워 둔다.*사이 기록: 백해든과 도의현/);
  assert.equal(earnedXp(s) - before, 100);
  assert.equal(s.field.coins - coins, 20);
  assert.equal(s.items['item.guild.gx01'], 1);
  assert.equal(activeExpeditionView(s), null);
  assert.equal(pairNotes(s)[0].line, '백해든과 도의현 · 협곡 원정 뒤로 문턱을 한 번 넘었다');
  assert.ok(!expeditionPostings(s).some(entry => entry.id === 'gx01'), '이야기 공고는 한 번');
  s.scenePeople = ['백해든', '도의현'];
  assert.deepEqual(guildPromptContext(s).guild.pairNotes, ['백해든과 도의현 · 협곡 원정 뒤로 문턱을 한 번 넘었다']);
  s.scenePeople = ['백해든'];
  assert.equal(guildPromptContext(s).guild?.pairNotes, undefined);
  const r = reload(s);
  assert.equal(earnedXp(r), earnedXp(s));
});

// 100층 문을 지나 200층까지 공략한 등반자.
function summitClimber(name) {
  const s = climber(100, name);
  s.tower.gate100Opened = true;
  s.tower.exploredFloors = Array.from({length:201}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length:201}, (_, i) => i);
  s.tower.observedFloors = Array.from({length:200}, (_, i) => i+1);
  s.tower.highestFloor = 200;
  for (let i = 101; i <= 200; i++) for (const list of [s.visited, s.discovered]) if (!list.includes('tower'+i)) list.push('tower'+i);
  validateRecord(s);
  return s;
}

test('이야기 공고 36편을 모두 끝까지 걸을 수 있고, 갈림과 결말의 모든 선택이 글로 이어진다', () => {
  // 갈림 선택(최대 3) × 결말 선택(최대 3)을 돌려 가며 36편을 아홉 번 완주한다.
  for (let forkIndex = 0; forkIndex < 3; forkIndex++) for (let campIndex = 0; campIndex < 3; campIndex++) {
    const s = summitClimber('완주자 ' + forkIndex + campIndex);
    const done = new Set();
    for (let guard = 0; guard < 60; guard++) {
      atBranch(s, 'hq');
      const posting = expeditionPostings(s).find(entry => entry.kind === 'story' && !entry.accepted);
      if (!posting) break;
      assert.ok(!done.has(posting.id), posting.id + ' 한 번만 붙는다');
      const story = STORY_EXPEDITIONS.find(entry => entry.id === posting.id);
      const fork = story.fork.options[forkIndex % story.fork.options.length];
      const camp = story.camp.options[campIndex % story.camp.options.length];
      op(s, {type:'guild-expedition-join', id:posting.id});
      const lines = walkExpedition(s, view => view.nextAct === 2 ? fork.key : view.nextAct === 3 ? camp.key : view.choices[0].key);
      assert.equal(lines.length, 3, posting.id);
      assert.ok(lines[0].includes(story.check), posting.id + ' 출발 점검');
      assert.ok(lines[1].includes(fork.result), posting.id + ' 갈림 ' + fork.key);
      assert.ok(lines[2].includes(story.camp.lead[fork.key]) && lines[2].includes(camp.result), posting.id + ' 결말 ' + camp.key);
      assert.equal(pairNotes(s).find(note => note.id === posting.id).line, story.leader + (/[가-힣]$/u.test(story.leader) && (story.leader.charCodeAt(story.leader.length - 1) - 0xac00) % 28 ? '과' : '와') + ' ' + story.companion + ' · ' + camp.note);
      assert.equal(s.items['item.guild.' + posting.id], 1, posting.id + ' 기념품');
      done.add(posting.id);
    }
    assert.equal(done.size, STORY_EXPEDITIONS.length, '빠진 공고: ' + STORY_EXPEDITIONS.filter(story => !done.has(story.id)).map(story => story.id).join(', '));
  }
});

test('잘못 눌러 빠진 이야기 공고는 게시판에 다시 붙고, 정기 공고만 그 회차에 내려간다', () => {
  const s = climber(40, '되돌아온 사람');
  atBranch(s, 'floodgarden');
  assert.ok(expeditionPostings(s).some(entry => entry.id === 'gx02'));
  // 합류하자마자 빠진 경우(같은 자리의 단추를 두 번 누른 경우)
  op(s, {type:'guild-expedition-join', id:'gx02'});
  assert.match(guildWindowView(s, {tab:'board', pick:'gx02'}), /data-command="guild-expedition-drop"[^>]*data-confirm="「여백의 한 줄」 원정에서 빠질까요\?/u, '빠지기 단추는 한 번 묻는다');
  op(s, {type:'guild-expedition-drop', id:'gx02'});
  assert.ok(expeditionPostings(s).some(entry => entry.id === 'gx02' && !entry.accepted), '합류 직후 빠져도 다시 붙는다');
  // 출발 점검까지 하고 빠진 경우
  const t = climber(40, '한 막만 걸은 사람');
  atBranch(t, 'floodgarden');
  op(t, {type:'guild-expedition-join', id:'gx02'});
  op(t, {type:'guild-expedition-act', id:'gx02', choice:'check'});
  assert.equal(activeExpeditionView(t).nextAct, 2);
  assert.match(op(t, {type:'guild-expedition-drop', id:'gx02'}), /「여백의 한 줄」 공고는 게시판에 다시 붙는다/u);
  assert.equal(activeExpeditionView(t), null);
  const back = expeditionPostings(t).find(entry => entry.id === 'gx02');
  assert.ok(back && !back.accepted, '빠진 이야기 공고가 다시 붙는다');
  const r = reload(t);
  assert.ok(expeditionPostings(r).some(entry => entry.id === 'gx02'), '다시 불러와도 붙어 있다');
  op(t, {type:'guild-expedition-join', id:'gx02'});
  assert.equal(activeExpeditionView(t).nextAct, 1, '다시 합류하면 출발 점검부터 한다');
  const lines = walkExpedition(t);
  assert.match(lines[2], /사이 기록: 사현우와 사현서/u);
  assert.ok(!expeditionPostings(t).some(entry => entry.id === 'gx02'), '끝까지 마친 공고는 한 번');

  atBranch(t, 'floodgarden');
  const regular = expeditionPostings(t).find(entry => entry.kind === 'regular');
  op(t, {type:'guild-expedition-join', id:regular.id});
  assert.match(op(t, {type:'guild-expedition-drop', id:regular.id}), /다른 일손을 구해 떠난다/u);
  assert.ok(!expeditionPostings(t).some(entry => entry.id === regular.id), '정기 공고는 그 회차에 다시 붙지 않는다');
});

test('정기 공고는 지점 단골이 대장이고, 두 막 뒤 수당과 재료를 준다', () => {
  const s = climber(40, '일손');
  atBranch(s, 'sailport');
  const regular = expeditionPostings(s).find(entry => entry.kind === 'regular');
  assert.ok(GUILD_BRANCHES.find(branch => branch.id === 'sailport').regulars.some(([name]) => name === regular.leader));
  op(s, {type:'guild-expedition-join', id:regular.id});
  const coins = s.field.coins;
  const lines = walkExpedition(s);
  assert.equal(lines.length, 2);
  assert.match(lines[1], /^현장 일.*원정 \+100 XP/);
  assert.ok(s.field.coins - coins >= 8);
  assert.ok(!expeditionPostings(s).some(entry => entry.id === regular.id));
});

test('원정 공고는 창구 창 게시판에 붙고, 합류한 원정은 장면 띠와 행동 칸으로 이어진다', () => {
  const s = climber(40, '게시판');
  atBranch(s, 'redforge');
  const html = guildWindowView(s, {tab:'board', pick:'gx01'});
  assert.match(html, /원정 공고/);
  assert.match(html, /「다른 사람 편에 보낸 고리」/);
  assert.match(html, /합류하기/);
  op(s, {type:'guild-expedition-join', id:'gx01'});
  const scene = guildSceneBanners(s);
  assert.match(scene, /합동 원정/);
  assert.match(scene, /원정 행동/);
  assert.match(scene, /data-command="guild-expedition-act"/);
  // 합동 원정 행동도 구조 행동처럼 기본은 접고, 펼치면 선택지를 카드 격자로 보인다.
  const fold = guildSceneBanners(s).match(/<details class="guild-acts guild-fold-acts guild-expedition-acts is-expedition" data-guild-expedition-fold( open)? aria-label="원정 행동">/);
  assert.ok(fold);
  assert.equal(fold[1], undefined, '처음에는 접혀 있다');
  assert.match(guildSceneBanners(s), /<summary><span class="guild-acts-title">원정 행동<\/span><span class="guild-acts-step">1 \/ 3 · [^<]+ · 선택 \d<\/span>/);
  assert.match(guildSceneBanners(s), /<div class="guild-acts-grid">\s*<button[^>]*class="[^"]*guild-arow/);
  assert.match(guildSceneBanners(s), /<span class="guild-arow-meta">(?:<span class="guild-tag[^"]*">[^<]+<\/span>)*<span class="guild-tag is-time">\d+분<\/span><\/span>/);
  assert.match(guildWindowView(s, {tab:'board', pick:'gx01'}), /data-guild-expedition-fold open aria-label="원정 행동"/, '창구 양피지 안에서는 펼쳐 둔다');
});

import {gazetteDeskView, gazetteIssue, issueAssignments, publishedIssues} from '../dist/game/guild-gazette.js';
import {validGazette} from '../dist/game/guild-gazette-data.js';

function goInterview(s, person) {
  if (person.generated) { setLocation(s, person.origin); return; }
  const branch = GUILD_BRANCHES.find(entry => entry.regulars.some(([name]) => name === person.name));
  if (branch) atBranch(s, branch.id);
  else setLocation(s, 'tower38');
}

test('회보 과제는 한 호에 셋이고, 취재·원고 넘기기로 기사가 실리며 열흘 뒤 호에 나온다', () => {
  const s = climber(40, '기고자');
  const desk = gazetteDeskView(s);
  assert.equal(desk.assignments.length, 3);
  assert.equal(publishedIssues(s).length, 0);
  const before = earnedXp(s), coins = s.field.coins;
  const assignment = desk.assignments.find(entry => entry.people.length);
  const person = assignment.people[0];
  setLocation(s, 'tower5');
  if (!person.generated) assert.throws(() => op(s, {type:'guild-interview', id:assignment.id, choice:person.name}), /지금 여기 없어/);
  goInterview(s, person);
  assert.match(op(s, {type:'guild-interview', id:assignment.id, choice:person.name}), /^회보 취재/);
  const draft = s.field.guild.gazette.articles[0];
  assert.equal(draft.tier, 'anon', '얼굴만 아는 사이는 이름을 빼 달라고 한다');
  atBranch(s, 'hq');
  assert.match(guildWindowView(s, {tab:'gazette-write'}), /원고 넘기기/);
  const text = op(s, {type:'guild-article-submit', id:assignment.id, form:{angle:'smile', title:'바람 부는 날의 셈법', wording:'passed', anon:'name'}});
  assert.match(text, /「바람 부는 날의 셈법」/);
  assert.equal(earnedXp(s) - before, 25);
  assert.equal(s.field.coins - coins, 5);
  assert.ok(validGazette(s.field.guild.gazette));
  assert.equal(reload(s).field.guild.gazette.articles[0].title, '바람 부는 날의 셈법');

  advanceWorldClock(s, 11 * 1440);
  const issues = publishedIssues(s);
  assert.equal(issues[0], 1);
  const issue = gazetteIssue(s, 1);
  assert.equal(issue.articles[0].title, '바람 부는 날의 셈법');
  assert.match(issue.articles[0].body, /이름을 밝히지 말아 달라는 한 사람/);
  assert.deepEqual(issue.columns.map(col => col.name), ['바뀐 길','짧은 징조','내기판 배당','유실물 공고','우편 소식','돌아온 이름','다음 원정','회합 기록']);
  assert.match(guildWindowView(s, {tab:'gazette'}), /제1호/);
});

test('구조를 마치면 「돌아온 이름」 과제가 나오고, 구한 사람의 고향에서 취재해 검토를 거쳐 싣는다', () => {
  const s = climber(40, '구조 기자');
  op(s, {type:'guild-enroll', id:'on'});
  op(s, {type:'guild-rescue-accept', id:guildRescueBoard(s).pin.id});
  const person = guildRescueBoard(s).active.person;
  walkRescue(s);
  const assignment = issueAssignments(s).find(entry => entry.topic.id === 'returned');
  assert.ok(assignment, '구조 결과가 회보 과제로 이어진다');
  assert.equal(assignment.people[0].name, person.name);
  setLocation(s, person.origin);
  op(s, {type:'guild-interview', id:'returned', choice:person.name});
  atBranch(s, 'hq');
  assert.throws(() => op(s, {type:'guild-article-submit', id:'returned', form:{angle:'fact', title:''}}), /주연호/);
  assert.match(op(s, {type:'guild-article-submit', id:'returned', form:{angle:'fact', title:'', wording:'passed', anon:'anon'}}), /검토 · 주연호/);
  advanceWorldClock(s, 11 * 1440);
  const issue = gazetteIssue(s, publishedIssues(s)[0]);
  assert.match(issue.columns.find(col => col.name === '돌아온 이름').lines.join(' '), new RegExp(person.name));
});

test('고정 인물이 조난된 의뢰는 의뢰인과 조난자가 호감도 +5씩, 기념품 하나', () => {
  const s = climber(40, '이름 있는 구조');
  // 구조 슬롯은 기록 id로 씨앗을 정한다. 무작위 id면 12슬롯 안에 하늘 조난이 안 나올 때가 있어 id를 고정한다.
  s.id = 'guild-named-rescue-test';
  op(s, {type:'guild-enroll', id:'on'});
  op(s, {type:'guild-rescue-accept', id:guildRescueBoard(s).pin.id});
  walkRescue(s);
  // 단우주와 가까워진 뒤 다음 슬롯들 가운데 하늘 조난이 나온다.
  s.log.push({id:'bond', role:'system', text:'', place:s.place, turn:s.turn, affinityShift:[{person:'단우주', points:40}]});
  let pin = null;
  for (let i = 0; i < 12 && !pin; i++) {
    advanceWorldClock(s, 3 * 1440);
    const board = guildRescueBoard(s);
    if (board.pin?.named === 'haneul') pin = board.pin;
  }
  assert.ok(pin, '하늘 조난이 슬롯에 나온다');
  const before = characterAffinities(s).get('하늘')?.score ?? 0;
  const client = characterAffinities(s).get('단우주').score;
  op(s, {type:'guild-rescue-accept', id:pin.id});
  const lines = walkRescue(s);
  assert.match(lines[3], /단우주 호감도 \+5.*하늘 호감도 \+5/);
  assert.equal(characterAffinities(s).get('하늘').score - before, 5);
  assert.equal(characterAffinities(s).get('단우주').score - client, 5);
  assert.equal(s.items['item.guild.haneul'], 1);
});

test('등반패 도장 1안: 6개 지부 이형 목판 인장과 제목줄 미니 도장을 영문 없이 그린다', () => {
  const s = climber(40);
  atBranch(s, 'redforge');
  op(s, {type:'guild-register', id:'redforge'});
  atBranch(s, 'sailport');
  op(s, {type:'guild-register', id:'sailport'});

  const title = guildWindowTitle(s);
  assert.match(title.extra, /class="guild-seal"[^>]*><svg class="guild-seal-svg"[\s\S]*?도장/u);
  assert.doesNotMatch(title.extra, /[A-Za-z]{4,}(?![^<]*>)/u, '제목줄 미니 도장에 영문 표기가 없다');

  const ledger = guildWindowView(s, {tab:'ledger'});
  for (const branch of GUILD_BRANCHES) {
    assert.match(ledger, new RegExp(`data-branch="${branch.id}"`, 'u'), branch.id);
  }
  assert.equal((ledger.match(/class="guild-stamp is-done"/gu) || []).length, 2);
  assert.equal((ledger.match(/class="guild-stamp-svg"/gu) || []).length, 6);
  const stampsHTML = ledger.match(/<div class="guild-stamps">[\s\S]*?<\/div>/u)?.[0] || '';
  assert.doesNotMatch(stampsHTML, /[A-Za-z]{4,}(?![^<]*>)/u, '등반패 도장에 영문 표기가 없다');
});

test('길드 회보 2안: 석판 특보 · 크롭 동판화 배너 · 배당표 · 핀 유실물 · 검인 도장을 그린다', () => {
  assert.ok(existsSync(new URL('../dist/assets/guild/gazette-banner.webp', import.meta.url)), '크롭된 동판화 배너 자산이 있다');
  const css = readFileSync(new URL('../dist/ui/guild.css', import.meta.url), 'utf8');
  assert.match(css, /url\(\.\.\/assets\/guild\/gazette-banner\.webp\)/u);

  const s = climber(40, '백영원');
  s.id = 'guild-gaz-flake-2'; // Includes a quoted notice; HTML entities are not visible English.
  advanceWorldClock(s, 12 * 1440);
  const html = guildWindowView(s, {tab:'gazette'});
  const paper = html.match(/<article class="guild-paper guild-parch"[\s\S]*?<\/article>/u)?.[0] || '';
  assert.ok(paper, '회보 지면이 그려진다');
  assert.match(paper, /class="guild-gaz-issue-blk"/u);
  assert.match(paper, /본부 공식 발행/u);
  assert.match(paper, /class="guild-gaz-engraving"/u);
  assert.match(paper, /class="guild-gaz-odds-row"[\s\S]*?class="guild-gaz-odds-val">×[\d.]+/u);
  assert.match(paper, /class="guild-paper-col guild-gaz-lost"[\s\S]*?class="guild-gaz-pin"/u);
  assert.match(paper, /class="guild-paper-col guild-gaz-returned"[\s\S]*?귀환 장부 대조/u);
  assert.match(paper, /서기 검열/u);
  const visible = paper.replace(/<[^>]*>|&(?:quot|apos|amp|lt|gt|#\d+|#x[\da-f]+);/giu, '');
  assert.doesNotMatch(visible, /[A-Za-z]{4,}/u, '회보 표기에 영문 글자가 없다');
});

test('통합 원정 행동(A안): 구조 행동을 단일 원정 행동 칸에 합치고 중복 시간·부가 태그를 제거한다', () => {
  const s = climber(50, '백영원');
  atBranch(s, 'sailport');
  op(s, {type:'guild-enroll', id:'on'});
  const pin = guildRescueBoard(s).pin;
  assert.ok(pin, '붉은 핀이 있다');
  op(s, {type:'guild-rescue-accept', id:pin.id});
  const branch = rescueLedgerBranch(s, guildRescueBoard(s).active);
  atBranch(s, branch.id);
  // 1단계(장부): 마을에서도 단일 원정 행동 칸에 구조 행동이 들어가며 15분이 한 번만 표기된다.
  const step1Guild = guildUnifiedActions(s);
  assert.equal(step1Guild.count, 1);
  assert.match(step1Guild.html, /<span class="d3-act-pill">구조<\/span>/u);
  assert.equal((step1Guild.html.match(/15분/gu) || []).length, 1, '통합 행에 15분이 중복되지 않는다');
  const legacyStep1 = rescueActions(s);
  assert.equal((legacyStep1.match(/15분/gu) || []).length, 1, '레거시 구조 카드에도 15분이 중복되지 않는다');
  const townFold = sceneActionCards(s);
  assert.match(townFold, /<details class="d3-act-fold"/u);
  assert.doesNotMatch(townFold, /guild-rescue-acts/u);
  assert.match(townFold, /구조 1\/4 · 장부/u);

  // 2단계(찾기)로 진행해 해당 층 + 구역 후속 지원 행동이 한 칸에 통합되는지 확인한다.
  op(s, {type:'guild-rescue-step', id:pin.id, choice:'ledger'});
  const active = guildRescueBoard(s).active;
  setLocation(s, 'tower' + active.floor);
  s.tower.activeFloor = active.floor;
  const zoneId = 'Z0' + Math.min(9, Math.ceil(active.floor / 10));
  s.tower.routeBook = {zoneEffects: {[zoneId]: {passage: {floor: active.floor, used: false}}}};
  const floorFold = sceneActionCards(s);
  assert.equal((floorFold.match(/<details class="d3-act-fold"/gu) || []).length, 1, '단일 원정 행동 접기 칸만 그려진다');
  assert.doesNotMatch(floorFold, /guild-rescue-acts/u, '별도 구조 행동 칸이 따로 생기지 않는다');
  assert.match(floorFold, /<span class="d3-act-fold-flag">구조 2\/4 · 찾기<\/span>/u);
  assert.match(floorFold, /<span class="d3-act-pill">구조<\/span>/u);
  assert.match(floorFold, /class="expedition-route\b/u);
  assert.match(floorFold, /class="expedition-route-meta d3-only"[\s\S]*?환경 피로 해소[\s\S]*?구역당 1회/u);
  const metaMatches = floorFold.match(/class="expedition-route-meta d3-only">[\s\S]*?<\/span><\/button>/gu) || [];
  assert.ok(metaMatches.length >= 1);
  assert.equal((metaMatches[0].match(/구역당 1회/gu) || []).length, 1, '구역당 1회가 중복 표기되지 않는다');
});
