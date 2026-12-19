import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {activeAnnexCompanion, migrateHousemate} from '../dist/game/annex.js';
import {initialAnnex} from '../dist/game/annex-data.js';
import {setHousemate, yardHome} from '../dist/game/yard.js';
import {porchUnavailablePeople} from '../dist/game/gate-notes.js';
import {changeParty} from '../dist/game/party.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {guildNpcFocusSummary} from '../dist/game/guild-hall.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {rollArrivalBoardQuests} from '../dist/game/board-quests.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

// 10층을 넘기고 종문성에 거처를 둔 기록. 안채와 뒤뜰이 열려 있다.
function settled(lovers = []) {
  const state = createGame({name:'동거 검수', homeCity:'bellgate'});
  const floors = Array.from({length:24}, (_, n) => n);
  state.place = 'tower0';
  state.visited = [...new Set([...state.visited, 'bellgate', ...floors.map(n => 'tower'+n)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:23, exploredFloors:floors,
    clearedFloors:floors.slice(0, 23), observedFloors:floors.slice(1, 23), hornObserved:true});
  lovers.forEach(({name, stage}, i) => state.log.push({id:'love-'+i, role:'system', place:'bellgate', turn:0,
    text:name+'과(와) '+stage+' 사이가 되었다.', giftAction:{person:name, points:70, bypassDailyCap:true, relationSet:stage}}));
  return state;
}

test('안채와 뒤뜰은 동거인 한 사람을 따르고, 옛 거처 동반자는 한 번만 동거인으로 옮긴다', () => {
  const s = settled([{name:'사현서', stage:'연인'}, {name:'남라온', stage:'약혼자'}]);
  assert.equal(activeAnnexCompanion(s), null, '연인이 있어도 동거인을 정하지 않으면 혼자 산다');
  setHousemate(s, '사현서');
  assert.equal(activeAnnexCompanion(s).name, '사현서');
  assert.equal(activeAnnexCompanion(s).isRomantic, true);
  setHousemate(s, '원새벽');
  assert.equal(activeAnnexCompanion(s).name, '원새벽');
  assert.equal(activeAnnexCompanion(s).stage, '동거인');

  // 옛 저장본: 안채가 고른 연인이 동거인으로 옮겨지고 옛 칸은 사라진다.
  const old = settled([{name:'사현서', stage:'연인'}, {name:'남라온', stage:'약혼자'}]);
  old.tower.yard.annex = {...initialAnnex(), partner:'사현서'};
  const loaded = reload(old);
  assert.equal(yardHome(loaded).mate, '사현서');
  assert.equal(Object.hasOwn(loaded.tower.yard.annex, 'partner'), false);
  validateRecord(loaded);

  // 고른 적이 없으면(칸은 있고 값이 비어 있음) 가장 깊은 관계의 연인을 옮긴다.
  const auto = settled([{name:'사현서', stage:'연인'}, {name:'남라온', stage:'약혼자'}]);
  auto.tower.yard.annex = {...initialAnnex(), partner:null};
  assert.equal(migrateHousemate(auto), true);
  assert.equal(yardHome(auto).mate, '남라온');

  // 이미 동거인을 정해 두었으면 그 선택을 지킨다.
  const kept = settled([{name:'사현서', stage:'연인'}]);
  kept.tower.yard.home = {mate:'원새벽', solo:false};
  kept.tower.yard.annex = {...initialAnnex(), partner:'사현서'};
  assert.equal(yardHome(reload(kept)).mate, '원새벽');
});

test('같이 사는 동거인은 자기 집 평상의 손님 후보가 아니다', () => {
  const s = settled();
  setHousemate(s, '단우주');
  assert.ok(porchUnavailablePeople(s).has('단우주'));
});

test('다른 곳에서 독립 활동 중인 사람은 부를 수도, 이 자리에 나타날 수도 없다', () => {
  const s = createGame({name:'활동 검수'}, {firstMeeting:'사현서', travelTogether:false});
  s.career.npcActivities = {version:1, completed:[], scheduled:[{id:'goal-1', name:'사현서', names:['사현서'],
    mode:'personal', goal:'단련', place:'redforge', startedAt:0, dueAt:360, disclosed:true}]};
  assert.throws(() => changeParty(s, 'join', '사현서'), /다른 곳에서 독립 활동 중이야/);
  assert.deepEqual(s.partyMembers, []);
  assert.equal(canAppearHere(s, '사현서'), false);
});

test('길드 회관은 수첩과 같은 관계 단계를 보여 준다', () => {
  const s = createGame({name:'단계 검수'}, {firstMeeting:'사현서'});
  s.turn++;
  s.log.push({id:crypto.randomUUID(), role:'system', place:s.place, turn:s.turn, text:'관계',
    rpChange:{field:'relationship', person:'사현서', value:'친구'}, rpUpdateOf:crypto.randomUUID()});
  s.turn++;
  const action = {id:crypto.randomUUID(), role:'player', place:s.place, turn:s.turn, text:'심한 말을 했다', sceneAction:'act'};
  s.log.push(action,
    {id:crypto.randomUUID(), role:'companion', place:s.place, turn:s.turn, speaker:'사현서', text:'응답'},
    {id:crypto.randomUUID(), role:'system', place:s.place, turn:s.turn, text:'기록', affinityEvent:'insult', person:'사현서', replyTo:action.id});
  const record = characterAffinities(s).get('사현서');
  assert.equal(record.confirmed, '친구');
  assert.equal(record.stage, '동료');
  assert.equal(guildNpcFocusSummary(s, '사현서').stage, record.stage);
});

test('직업 맞춤 의뢰는 등반 전 생업이 아니라 전직한 직업을 따른다', () => {
  const names = state => {
    const seen = new Set();
    for (let turn = 0; turn < 80; turn++) {
      state.turn = turn;
      for (const quest of rollArrivalBoardQuests(state, 'bellgate')) seen.add(quest.name);
    }
    return [...seen];
  };
  const s = createGame({name:'직업 검수', sheet:{job:'어부'}});
  assert.ok(!names(s).some(name => /전문 의뢰/u.test(name)), '전직 전에는 직업 맞춤 의뢰가 없다');
  s.career = {...s.career, jobId:'scout', stage:1};
  const listed = names(s);
  assert.ok(listed.some(name => name.startsWith('정찰병 전문 의뢰')), listed.join(' / '));
  assert.ok(!listed.some(name => name.startsWith('어부 전문 의뢰')));
  s.career = {...s.career, branchId:'tracker', stage:2};
  assert.ok(names(s).some(name => name.startsWith('추적자 전문 의뢰')));
});
