import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {
  APIARY_HONEY_ID,
  APIARY_WAX_ID,
  YARD_UPGRADES,
  hasYardUpgrade,
  kitchenMaxServings,
  porchTrayCap,
  ranchAgingSlotCap,
  validYardUpgrades,
} from '../dist/game/yard-upgrades-data.js';
import {
  apiaryStatus,
  buyYardUpgrade,
  deliverPantrySub,
  harvestApiary,
  pantrySubView,
  togglePantrySubTown,
} from '../dist/game/yard-upgrades.js';
import {compostPlot, gardenPlots, harvestPlot, plantSeed} from '../dist/game/yard.js';
import {
  adoptLivestock,
  animalStatus,
  buyHay,
  ranchViewData,
  shipRanchItem,
  startIncubation,
  startRanchAging,
} from '../dist/game/ranch.js';
import {settleRanchShipping, shippingView} from '../dist/game/ranch-shipping.js';
import {addStove, cookDish, kitchenStoves} from '../dist/game/kitchen.js';
import {setPorchTea} from '../dist/game/gate-notes.js';
import {changeParty} from '../dist/game/party.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {ranchView} from '../dist/ui/ranch.js';
import {kitchenView} from '../dist/ui/kitchen.js';
import {gateView} from '../dist/ui/yard-gate.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

function makeBackyardState() {
  const state = createGame({name: '농장주'}, {firstMeeting: '사현서', travelTogether: true});
  const cleared = 20;
  const floors = Array.from({length: cleared + 2}, (_, n) => n);
  state.place = 'tower0';
  state.visited = [...new Set([...state.visited, 'bellgate', 'orchardfold', 'sailport', 'redforge', ...floors.map(n => 'tower' + n)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {
    activeFloor: 0,
    highestFloor: cleared + 1,
    exploredFloors: floors,
    clearedFloors: floors.filter(n => n <= cleared),
    observedFloors: floors.slice(1).filter(n => n <= cleared),
    hornObserved: true,
  });
  state.field.coins = 20000;
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {'사현서': 90}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: [{name: '사현서', trust: 90}],
  };
  validateRecord(state);
  return state;
}

test('뒤뜰 13종 증축 데이터 및 선행 조건·세이브 검증', () => {
  const yardOnly = YARD_UPGRADES.filter(u => u.group !== 'wardrobe');
  assert.equal(yardOnly.length, 13);
  const totalCost = yardOnly.reduce((sum, u) => sum + u.cost, 0);
  assert.equal(totalCost, 8100); // 81은화
  // 안채 의상실 증축 3종(마네킹 단상 3.5 + 7은화, 증기 다림질 5은화)은 뒤뜰 13종과 따로 센다.
  const wardrobe = YARD_UPGRADES.filter(u => u.group === 'wardrobe');
  assert.deepEqual(wardrobe.map(u => u.id), ['wardrobe-mannequin-1', 'wardrobe-mannequin-2', 'wardrobe-steam-press']);
  assert.equal(wardrobe.reduce((sum, u) => sum + u.cost, 0), 1550);

  // 선행 조건 미충족 시 구매 및 validYardUpgrades 거부
  const state = makeBackyardState();
  assert.throws(() => buyYardUpgrade(state, 'garden-greenhouse'), /돌우물/);
  assert.throws(() => buyYardUpgrade(state, 'ranch-aging-2'), /1단계/);
  assert.throws(() => buyYardUpgrade(state, 'kitchen-hearth-2'), /1단계/);

  assert.equal(validYardUpgrades(undefined), true);
  assert.equal(validYardUpgrades({owned: ['garden-greenhouse']}), false);
  assert.equal(validYardUpgrades({owned: ['garden-well', 'garden-well']}), false);
  assert.equal(validYardUpgrades({owned: ['garden-well'], pantryTowns: ['bellgate', 'orchardfold', 'sailport', 'redforge']}), false);
});

test('텃밭 4종 증축: 돌우물 자동 물주기 · 퇴비 화단(+1수확) · 양봉장(꽃 보너스) · 유리 온실(제철 2배)', () => {
  const state = makeBackyardState();
  state.items['item.yard.seed.z01'] = 4; // 안개 약초 (24h)
  state.items['item.room.seed.z12'] = 1; // 꽃 작물 (shape: 'flower')
  state.items['item.ranch.rich-compost'] = 1;

  // 1) 돌우물 & 물길: 물주기 없이도 성장 6시간 단축 (24h -> 18h)
  buyYardUpgrade(state, 'garden-well');
  plantSeed(state, 0, 'item.yard.seed.z01');
  const p0 = gardenPlots(state)[0];
  assert.equal(p0.autoWatered, true);
  assert.equal(p0.wateredToday, true);
  assert.equal(p0.canWater, false);
  assert.equal(p0.left, 18 * 60);

  // 2) 발효 퇴비 화단: 고급 퇴비(-18h, 최소 6h) + 수확 +1
  buyYardUpgrade(state, 'garden-compost');
  compostPlot(state, 0, 'rich');
  assert.equal(gardenPlots(state)[0].compost, 2);
  assert.equal(gardenPlots(state)[0].left, 6 * 60);

  // 3) 유리 온실: 제철 기간 12h -> 24h
  buyYardUpgrade(state, 'garden-greenhouse');
  advanceWorldClock(state, 20 * 60); // 6h에 다 자라고 14h 경과 -> 온실 없으면 제철 지났으나 온실(24h) 덕분에 여전히 제철!
  const ripeView = gardenPlots(state)[0];
  assert.equal(ripeView.ready, true);
  assert.equal(ripeView.inSeason, true);
  const beforeRipe = state.items['item.yard.ripe.z01'] || 0;
  const hMsg = harvestPlot(state, 0);
  assert.match(hMsg, /발효 퇴비 \+1/);
  // 기본 2개 + 퇴비 +1 = 최소 3개
  assert.ok((state.items['item.yard.ripe.z01'] || 0) >= beforeRipe + 3);

  // 4) 뒤뜰 양봉장: 꽃 작물 심으면 꿀 ×2 + 밀랍 ×1
  buyYardUpgrade(state, 'garden-apiary');
  plantSeed(state, 1, 'item.room.seed.z12');
  assert.equal(apiaryStatus(state).flowerBonus, true);
  assert.equal(apiaryStatus(state).honeyQty, 2);
  const apiaryMsg = harvestApiary(state);
  assert.match(apiaryMsg, /꿀 절임 건과 ×2/);
  assert.equal(state.items[APIARY_HONEY_ID], 2);
  assert.equal(state.items[APIARY_WAX_ID], 1);
  assert.throws(() => harvestApiary(state), /이미 양봉장/);

  assert.ok(reload(state));
});

test('목장 5종 증축: 자동 여물통 · 부화기 보온등(-25%) · 숙성고 9/12칸 · 전속 납품 수거인(+10%+동료흥정)', () => {
  const state = makeBackyardState();
  // 닭 1마리 들이기 + 건초 5개 + 공룡알 1개 + 우유/달걀 가공재료
  const adoptRes = adoptLivestock(state, 'chicken', 'Leghorn', '꼬꼬');
  assert.equal(adoptRes.ok, true, adoptRes.reason);
  state.items['item.ranch.dino-egg'] = 1;
  state.items['item.ranch.milk'] = 20;
  state.items['item.ranch.egg'] = 5;

  // 1) 자동 여물통: 구매 직후 + 건초 구매 시 자동 급이
  buyYardUpgrade(state, 'ranch-autofeed');
  buyHay(state, 5);
  assert.equal(state.tower.yard.ranch.animals[0].fedDay >= 0, true);
  assert.equal(state.items['item.ranch.hay'], 4);

  // 2) 부화기 보온등: 72h -> 54h (-25%)
  buyYardUpgrade(state, 'ranch-incubator');
  const incRes = startIncubation(state, 'Ankylo');
  assert.equal(incRes.ok, true, incRes.reason);
  const incDur = state.tower.yard.ranch.incubator.readyAt - state.tower.yard.ranch.incubator.startedAt;
  assert.equal(incDur, 54 * 60);
  // 새끼 성장도 48h -> 36h
  const babyCheck = animalStatus(state, {uid: 'b1', species: 'chicken', breed: 'Leghorn', name: '병아리', bornAt: 0, lastProduceAt: 0, boost: 0, fedDay: -1});
  assert.ok(babyCheck.growLeft <= 36 * 60);

  // 3) 숙성고 1단계(9칸) -> 2단계(12칸)
  assert.equal(ranchAgingSlotCap(state), 6);
  buyYardUpgrade(state, 'ranch-aging-1');
  assert.equal(ranchAgingSlotCap(state), 9);
  buyYardUpgrade(state, 'ranch-aging-2');
  assert.equal(ranchAgingSlotCap(state), 12);
  assert.equal(ranchViewData(state).agingSlots, 12);
  // 7번째 숙성 작업도 정상 시작 & 세이브 검증 통과!
  state.items['item.ranch.truffle'] = 10;
  for (let i = 0; i < 7; i++) {
    const res = startRanchAging(state, 'truffle-oil');
    assert.equal(res.ok, true, `${i + 1}번째 숙성 실패: ${res.reason}`);
  }
  assert.equal(state.tower.yard.ranch.aging.length, 7);
  assert.ok(reload(state));

  // 4) 전속 납품 수거인: 기본 +10% + 절친(신뢰 90) 사현서 매각 보너스 +20% = +30%
  buyYardUpgrade(state, 'ranch-ship-broker');
  shipRanchItem(state, 'item.ranch.egg', 5); // 기본가 3닢 × 5 = 15닢
  const sv = shippingView(state);
  assert.equal(sv.baseCoins, 15);
  assert.equal(sv.broker.active, true);
  assert.ok(sv.coins > 15, `expected broker payout (${sv.coins}) > base (15)`);
  const beforeCoins = state.field.coins;
  advanceWorldClock(state, 24 * 60);
  const settled = settleRanchShipping(state);
  assert.equal(settled.coins, sv.coins);
  assert.equal(state.field.coins, beforeCoins + sv.coins);
});

test('주방·평상 4종 증축: 대형 화덕 4/5칸 & 4/5인분 · 정기 장보기 · 평상 찬장 10개(기존 addStove 3칸 규칙 보존)', () => {
  const state = makeBackyardState();
  // 기존 3번째 화덕 규칙 보존 확인
  addStove(state);
  assert.equal(kitchenStoves(state).length, 3);
  assert.throws(() => addStove(state), /더 늘릴 수 없어/);

  // 대형 화덕 1단계(4화구·4인분) -> 2단계(5화구·5인분)
  buyYardUpgrade(state, 'kitchen-hearth-1');
  assert.equal(kitchenStoves(state).length, 4);
  assert.equal(kitchenMaxServings(state), 4);
  buyYardUpgrade(state, 'kitchen-hearth-2');
  assert.equal(kitchenStoves(state).length, 5);
  assert.equal(kitchenMaxServings(state), 5);

  // 실제로 5인분 조리 가능 + 세이브 검증 통과!
  state.items['item.yard.crop.z01'] = 10;
  state.items['item.yard.crop.z03'] = 10;
  state.items['item.town.pure-water'] = 10;
  const cookMsg = cookDish(state, 'kitchen.forest-soup', 5);
  assert.match(cookMsg, /5인분/);
  assert.ok(reload(state));

  // 도시 식재료 정기 장보기
  buyYardUpgrade(state, 'kitchen-pantry-sub');
  const pv = pantrySubView(state);
  assert.equal(pv.owned, true);
  assert.ok(pv.selected.length >= 1 && pv.selected.length <= 3);
  // 4번째 도시 추가 시도 시 차단
  const fourth = pv.available.find(t => !pv.selected.includes(t.region));
  assert.ok(fourth);
  assert.throws(() => togglePantrySubTown(state, fourth.region), /최대 3개/);
  const coinsBefore = state.field.coins;
  const delivMsg = deliverPantrySub(state);
  assert.match(delivMsg, /정기 식재료 배달 도착/);
  assert.equal(state.field.coins, coinsBefore - 50);
  // 3일 쿨다운 차단
  assert.throws(() => deliverPantrySub(state), /남았어/);
  advanceWorldClock(state, 3 * 24 * 60);
  assert.equal(pantrySubView(state).canDeliver, true);

  // 고급 다과 찬장: 평상 다과 5개 -> 10개
  assert.equal(porchTrayCap(state), 5);
  buyYardUpgrade(state, 'porch-cupboard');
  assert.equal(porchTrayCap(state), 10);
  state.items['item.lab.dish.cress-tea'] = 10;
  for (let i = 0; i < 8; i++) {
    setPorchTea(state, 'item.lab.dish.cress-tea', 0);
  }
  assert.equal(state.tower.yard.gate.tea.tray[0].qty, 8);
  assert.ok(reload(state));
});

test('뒤뜰 텃밭·목장·주방·평상 UI에 증축 탭과 안내가 정상 렌더링된다', () => {
  const state = makeBackyardState();
  buyYardUpgrade(state, 'garden-well');
  buyYardUpgrade(state, 'porch-cupboard');

  const gardenHtml = backyardWindowView(state, {tab: 'garden', gardenSub: 'upgrades'});
  assert.match(gardenHtml, /돌우물 자동 물길/);
  assert.match(gardenHtml, /발효 퇴비 화단/);
  assert.match(gardenHtml, /data-act="yard-upgrade-buy"/);

  const ranchHtml = ranchView(state, {sub: 'process'});
  assert.match(ranchHtml, /목장 편의 증축/);
  assert.match(ranchHtml, /전속 납품 수거인 계약/);

  const kitchenHtml = kitchenView(state, {sub: 'pantry'});
  assert.match(kitchenHtml, /주방 · 평상 편의 증축/);
  assert.match(kitchenHtml, /대형 화덕 증설 1단계/);

  const gateHtml = gateView(state);
  assert.match(gateHtml, /한 자리 10개까지/);
});
