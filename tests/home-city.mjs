import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {availableVoyages} from '../dist/game/voyage-routes.js';
import {PLACES} from '../dist/game/data.js';
import {
  HOME_CITIES,
  HOME_CITY_IDS,
  HOME_MOVE_COOLDOWN_MINUTES,
  HOME_MOVE_COST,
  HOMECOMING_AWAY_MINUTES,
  activeMorningBuff,
  homeCampMealBonus,
  homeCityId,
  homePromptContext,
  homeTravelSavedMinutes,
  isAtHomeCity,
  isHomeFreeRepair,
  leaveHomeCity,
  settleHomeCity,
  settleHomeState,
} from '../dist/game/home-city.js';
import {innStayPreview} from '../dist/game/town-inns.js';
import {townStanding} from '../dist/game/town-standing.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {changeParty} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {forceRandomMail, randomMailFacts, randomTemplateEligible} from '../dist/game/random-mail.js';
import {RANDOM_MAIL_BY_ID} from '../dist/game/random-mail-data.js';
import {syncMailState} from '../dist/game/mail.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {playerEditor, playerAnswers} from '../dist/ui/player-editor.js';
import {townInnButton} from '../dist/ui/views.js';
import {renderMap, mapPlaces} from '../dist/ui/map.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

const DAY = 24 * 60;

function makeCharacter(extra = {}) {
  const state = createGame({
    name: '여울',
    sheet: {
      level: '5',
      stats: {STR: 10, DEX: 10, INT: 10, VIT: 10, WIS: 10, LUK: 10},
      resources: {hp: 20, maxHp: 40, mp: 10, maxMp: 20},
    },
    ...extra,
  });
  state.field.coins = 100;
  validateRecord(state);
  return state;
}

test('all 42 home cities (17 tower + 25 overseas) map to real places with complete dwelling metadata', () => {
  const placeIds = new Set(PLACES.map(p => p.id));
  assert.equal(HOME_CITY_IDS.length, 42);
  for (const id of HOME_CITY_IDS) {
    assert.ok(placeIds.has(id), `place ${id} exists`);
    const spec = HOME_CITIES[id];
    assert.ok(spec.dwelling && spec.flavor && spec.prose.includes('{wake}'), `${id} dwelling metadata`);
    assert.ok(spec.perkTitle && spec.perkSummary && spec.perkKind, `${id} perk metadata`);
    assert.ok(spec.homecomingLines.length >= 3, `${id} homecoming lines`);
    assert.ok(spec.housewarmingLine.length > 5, `${id} housewarming line`);
  }
});

test('creation rules, Canaan promisehold gate, legacy migration and standing bonus', () => {
  const nomad = makeCharacter();
  assert.equal(homeCityId(nomad), null);
  assert.equal(townStanding(nomad, 'bellgate').level, 0);

  // 약속굴은 시작 소속이 가나안일 때만 캐릭터 생성에서 선택 가능하다.
  assert.throws(() => createGame({name: '일반', homeCity: 'promisehold'}), /가나안/u);
  const canaan = createGame({name: '모세부관', affiliation: 'canaan:procession', homeCity: 'promisehold'});
  assert.equal(homeCityId(canaan), 'promisehold');
  assert.ok(canaan.discovered.includes('promisehold'));
  validateRecord(canaan);

  // 종문성을 주거 도시로 선택하면 기본 평판이 '얼굴을 앎'(Lv.1, +3)으로 시작한다.
  const resident = makeCharacter({homeCity: 'bellgate'});
  assert.equal(homeCityId(resident), 'bellgate');
  assert.equal(isAtHomeCity(resident), true);
  assert.equal(townStanding(resident, 'bellgate').level, 1);
  assert.equal(townStanding(resident, 'bellgate').homeBonus, 3);
  assert.equal(townStanding(resident, 'redforge').homeBonus, 0);

  // 구버전 세이브 복원 호환
  const legacy = structuredClone(nomad);
  delete legacy.player.homeCity;
  delete legacy.home;
  const restored = restoreRecord(legacy);
  assert.equal(restored.player.homeCity, null);
  assert.equal(restored.home.city, null);
  validateRecord(restored);
});

test('resting at home city is free, grants morning buff, city-specific perk and weekly pet bond, and survives rewind', () => {
  const state = makeCharacter({homeCity: 'bellgate'});
  state.field.coins = 0; // 동화가 0닢이어도 내 거처에서는 무료로 쉴 수 있다.
  const floors = Array.from({length: 11}, (_, n) => n);
  state.visited = [...new Set([...state.visited, ...floors.map(n => 'tower' + n)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {highestFloor: 10, exploredFloors: floors, clearedFloors: floors, observedFloors: floors.slice(1), hornObserved: true});
  state.tower.cats.owned.push({id: 'cheese', points: 0, fedDay: null, firsts: [], minutes: 0});
  state.tower.cats.active = {id: 'cheese', since: 0};
  validateRecord(state);

  const preview = innStayPreview(state, 8);
  assert.equal(preview.isHome, true);
  assert.equal(preview.free, true);
  assert.equal(preview.price, 0);
  assert.equal(preview.blocked, '');

  advanceScene(state, {kind: 'inn-rest', hour: 8, expectedTurn: state.turn}, false);
  validateRecord(state);

  assert.equal(state.field.coins, 0);
  assert.equal(state.player.sheet.resources.hp, state.player.sheet.resources.maxHp);
  assert.equal(state.player.sheet.resources.mp, state.player.sheet.resources.maxMp);
  assert.equal(state.items['item.bellgate.halfmoon-bread'], 1, 'bellgate morning bread granted');
  assert.ok(activeMorningBuff(state), 'morning buff active on wake day');
  assert.equal(activeMorningBuff(state).fatigue, 1);
  assert.equal(state.tower.cats.owned[0].points, 1, 'weekly pet bond +1 at home');

  // 턴 되감기 시 거처 휴식 상태와 빵·버프가 원복된다.
  rewindToBeforeTurn(state, turnRewindTarget(state, state.turn));
  validateRecord(state);
  assert.equal(state.items['item.bellgate.halfmoon-bread'] || 0, 0);
  assert.equal(activeMorningBuff(state), null);
  assert.equal(state.tower.cats.owned[0].points, 0);

  // 비늘못 기상 집중(+1) 및 숯메 야영 식사(+2), 숨비곶 젖음 방어 확인
  const scalemere = makeCharacter({homeCity: 'scalemere'});
  scalemere.place = 'scalemere';
  scalemere.visited.push('scalemere');
  scalemere.discovered.push('scalemere');
  advanceScene(scalemere, {kind: 'inn-rest', hour: 8, expectedTurn: scalemere.turn}, false);
  assert.equal(scalemere.field.focused, true, 'scalemere tea grants morning focus');

  const charwood = makeCharacter({homeCity: 'charwood'});
  charwood.place = 'charwood';
  charwood.visited.push('charwood');
  charwood.discovered.push('charwood');
  advanceScene(charwood, {kind: 'inn-rest', hour: 8, expectedTurn: charwood.turn}, false);
  assert.equal(homeCampMealBonus(charwood), 2, 'charwood ember grants +2 camp meal bonus');

  // 집밥의 여운은 탑 층 통과 시 환경 피로를 1회 경감한다.
  const sunveil = makeCharacter({homeCity: 'sunveil'});
  sunveil.place = 'sunveil';
  sunveil.visited.push('sunveil');
  sunveil.discovered.push('sunveil');
  advanceScene(sunveil, {kind: 'inn-rest', hour: 8, expectedTurn: sunveil.turn}, false);
  assert.equal(activeMorningBuff(sunveil).fatigue, 2);
  const relief = recordNpcFloorPassage(sunveil, 15);
  assert.match(relief || '', /집밥의 여운/u);
  assert.equal(activeMorningBuff(sunveil).fatigue, 1);
});

test('home city shop discount prevents arbitrage, redforge offers free repair, and travel perks save time', () => {
  // 전 도시 시장 차익거래 불가 검증 (주거 도시 5% 할인 포함)
  for (const cityId of ['bellgate', 'redforge', 'sailport', 'floodgarden', 'orchardfold']) {
    const s = makeCharacter({homeCity: cityId});
    s.place = cityId;
    if (!s.visited.includes(cityId)) s.visited.push(cityId);
    if (!s.discovered.includes(cityId)) s.discovered.push(cityId);
    s.field.coins = 500;
    const view = fieldView(s);
    for (const store of view.townShops || []) {
      for (const offer of store.offers || []) {
        if (!(offer.basePrice > 2)) continue;
        s.items[offer.id] = 1;
        const after = fieldView(s);
        const resell = after.townShops?.find(st => st.id === store.id)?.sellOffers?.find(o => o.id === offer.id)
          || after.sellOffers?.find(o => o.id === offer.id);
        if (resell && !offer.specialty) {
          assert.ok(offer.price > resell.price, `${cityId} ${offer.id}: buy ${offer.price} must exceed sell ${resell.price}`);
        }
      }
    }
  }

  // 노을쇠 무료 대장간 정비
  const rf = makeCharacter({homeCity: 'redforge'});
  rf.place = 'redforge';
  rf.visited.push('redforge');
  rf.discovered.push('redforge');
  const armor = fieldView(rf).townShops.find(s => s.id === 'equipment').offers.find(o => o.subcategory === '방어구');
  rf.items[armor.id] = 1;
  rf.tower.npcTrail = {environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {[armor.id]: 3}, lining: null, brace: null};
  rf.field.coins = 0;
  assert.equal(isHomeFreeRepair(rf), true);
  const smith = fieldView(rf).blacksmith;
  assert.equal(smith.freeRepair, true);
  assert.equal(smith.repairAllCost, 0);
  performFieldAction(rf, {type: 'repair-all-gear', id: 'all', shopId: 'blacksmith', shopPlace: 'redforge', expectedRevision: rf.field.revision});
  assert.equal(rf.tower.npcTrail.wear[armor.id], 0);
  assert.equal(rf.field.coins, 0);

  // 돛나루 / 네갈래 / 바람말 이동 시간 단축
  const sp = makeCharacter({homeCity: 'sailport'});
  assert.equal(homeTravelSavedMinutes(sp, 'redforge', 'sailport', 60), 12);
  const fw = makeCharacter({homeCity: 'fourways'});
  assert.equal(homeTravelSavedMinutes(fw, 'fourways', 'orchardfold', 60), 9);
  const wm = makeCharacter({homeCity: 'windmane'});
  assert.equal(homeTravelSavedMinutes(wm, 'windmane', 'orchardfold', 60), 18);
});

test('settling for the first time is free, moving enforces standing, coins and 14-day cooldown, and leaving clears home', () => {
  const s = makeCharacter();
  const first = performFieldAction(s, {type: 'home-settle', id: 'bellgate', expectedRevision: s.field.revision});
  assert.match(first, /첫 거처를 정했다/u);
  assert.equal(homeCityId(s), 'bellgate');
  assert.equal(s.field.coins, 100, 'first settle is free');
  assert.equal(s.turn, 0, 'settling does not consume an RP turn');

  // 노을쇠로 이동: 14일 쿨다운에 걸린다.
  moveTo(s, 'redforge');
  assert.match(settleHomeState(s, 'redforge', {standingLevel: 1}).reason, /14일|뒤에 다시 옮길/u);

  // 14일 경과 후에도 평판이 Lv.0이면 막힌다.
  s.clock.elapsedMinutes += HOME_MOVE_COOLDOWN_MINUTES + 10;
  assert.match(settleHomeState(s, 'redforge', {standingLevel: 0}).reason, /얼굴을 앎/u);

  // 평판 Lv.1 충족 시 동화 20닢으로 이사 성공 + 이전 도시 주민 우대 회수.
  const moved = settleHomeCity(s, 'redforge', {standingLevel: 1});
  assert.equal(moved.ok, true);
  assert.equal(homeCityId(s), 'redforge');
  assert.equal(s.field.coins, 100 - HOME_MOVE_COST);
  assert.equal(townStanding(s, 'bellgate').homeBonus, 0);
  assert.equal(townStanding(s, 'redforge').homeBonus, 3);

  // 거처 정리
  const left = leaveHomeCity(s);
  assert.equal(left.ok, true);
  assert.equal(homeCityId(s), null);
  validateRecord(s);
});

test('homecoming event triggers after 72h away, housewarming invites companions, and neighbor mail & UI work', () => {
  const s = makeCharacter({homeCity: 'bellgate'});
  changeParty(s, 'join', '남라온');
  validateRecord(s);

  // 집들이 이벤트
  const hwId = 'bellgate-home-housewarming-남라온';
  assert.ok(cityActions(s).some(a => a.id === hwId), 'housewarming action appears for uninvited companion');
  advanceScene(s, {kind: 'discover', discovery: hwId, expectedTurn: s.turn}, false);
  assert.ok(s.home.invitedCompanions.includes('남라온'));
  assert.ok(!cityActions(s).some(a => a.id === hwId), 'housewarming is once per companion');
  assert.ok((characterAffinities(s).get('남라온')?.score ?? 0) > 0, 'housewarming raises companion affinity');

  // 타지 이동 후 3일(72시간) 이상 부재 후 귀가 이벤트 발동
  moveTo(s, 'redforge');
  assert.ok(s.home.lastAwayAt !== null);
  s.clock.elapsedMinutes += HOMECOMING_AWAY_MINUTES + 60;
  moveTo(s, 'bellgate');
  const hcId = 'bellgate-home-homecoming';
  assert.ok(cityActions(s).some(a => a.id === hcId), 'homecoming event appears after 3+ days away');
  advanceScene(s, {kind: 'discover', discovery: hcId, expectedTurn: s.turn}, false);
  assert.equal(s.home.lastAwayAt, null);
  assert.ok(!cityActions(s).some(a => a.id === hcId), 'homecoming clears once completed');

  // 이웃 잡우편 조건 및 배달
  const facts = randomMailFacts(s);
  assert.ok(facts.flags.has('home'));
  const homeTpl = RANDOM_MAIL_BY_ID.get('home.landlord.roof-check');
  assert.ok(homeTpl && randomTemplateEligible(homeTpl, facts));
  syncMailState(s);
  const forced = forceRandomMail(s, 'home.landlord.roof-check');
  assert.ok(forced.subject.includes('맷돌골') || forced.subject.includes('종문성'));
  validateRecord(s);

  // AI 프롬프트 문맥 & 지침
  const promptCtx = homePromptContext(s);
  assert.match(promptCtx, /주거 도시: 종문성\(맷돌골 화덕 옆 방\)/u);
  assert.match(promptCtx, /남라온/u);
  advanceScene(s, {kind: 'act', text: '둘러본다', expectedTurn: s.turn}, true);
  const req = buildTurnRequest({...s, ...s.pendingReply.scene, turn: s.pendingReply.turn, log: s.log.concat(s.pendingReply.scene.log)}, s.pendingReply.id);
  const parsedScene = JSON.parse(req.prompt);
  assert.equal(parsedScene.homeCity, promptCtx);
  assert.match(req.system, /homeCity/u);
  finishScene(s, s.pendingReply.id);

  // UI 렌더링 검증
  assert.match(playerEditor({player: s.player, mode: 'create'}), /주거 도시/u);
  assert.match(playerAnswers(s.player, 5), /맷돌골 화덕 옆 방/u);
  assert.match(townInnButton(s), /내 거처 · 무료/u);
  assert.match(renderMap({places: mapPlaces(s), current: s.place, visited: s.visited, selected: s.place, state: s}), /⌂ 종문성/u);
  assert.match(renderStatusNotebook(s), /맷돌골 화덕 옆 방/u);
});

test('overseas home cities support voyage discount, scholar focus, raft/corval speed, and player editor groups', () => {
  // 1) 칼리스카·하브비크·블랑포르 주거 시 원양 항로 배표 15% 할인
  const kaliska = makeCharacter({homeCity: 'kaliska'});
  setLocation(kaliska, 'sumbi');
  const qDiscount = availableVoyages(kaliska).find(q => q.to === 'blancfort');
  assert.equal(qDiscount.fare, Math.floor(14 * 0.85));
  assert.ok(qDiscount.notes.some(n => n.includes('칼리스카 거처 할인')));

  const havvik = makeCharacter({homeCity: 'havvik'});
  setLocation(havvik, 'sumbi');
  assert.equal(availableVoyages(havvik).find(q => q.to === 'blancfort').fare, Math.floor(14 * 0.85));

  // 2) 보크홀름·몬트페트라·나지르 scholar-focus 거처 휴식 시 집중(+1)
  for (const scholarCity of ['bokholm', 'montpetra', 'nazir']) {
    const s = makeCharacter({homeCity: scholarCity});
    setLocation(s, scholarCity);
    const preview = innStayPreview(s, 8);
    assert.equal(preview.isHome, true);
    assert.equal(preview.free, true);
    assert.equal(preview.focusBonus, true);
    advanceScene(s, {kind: 'inn-rest', hour: 8, expectedTurn: s.turn}, false);
    assert.equal(s.field.focused, true);
    validateRecord(s);
  }

  // 3) 타마랑 raft-speed (-30%) 및 코르발 crossroads-speed (-15%)
  const raftHome = makeCharacter({homeCity: 'tamarang'});
  assert.equal(homeTravelSavedMinutes(raftHome, 'tamarang', 'rumanga', 120), 36);
  const corvalHome = makeCharacter({homeCity: 'corval'});
  assert.equal(homeTravelSavedMinutes(corvalHome, 'corval', 'montpetra', 100), 15);
  assert.equal(homeTravelSavedMinutes(corvalHome, 'montpetra', 'corval', 100), 0);

  // 4) 캐릭터 생성 화면에 6개 먼 대륙 그룹이 모두 표시된다.
  const editorHtml = playerEditor({player: kaliska.player, mode: 'create'});
  for (const label of ['스발렌', '발테라', '아르데나', '미르자르', '사라와', '네브라', '대도서관 곁 제본공 다락', '석림 다리 아래 학당 서재']) {
    assert.ok(editorHtml.includes(label), `player editor should list ${label}`);
  }
});
