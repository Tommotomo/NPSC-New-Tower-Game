import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {guildCounterView, validGuild} from '../dist/game/guild.js';
import {PURCHASE_LIMIT, guildPurchaseView, purchaseItems, purchasePickId} from '../dist/game/guild-purchase.js';
import {lootBasePrice, lootSellPrice} from '../dist/game/loot-price.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {formatMoney} from '../dist/game/currency.js';
import {guildWindowView} from '../dist/ui/guild.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};
const HEIGHTS = [3, 15, 45, 80, 100, 133, 200];
function climber(highest, id = null) {
  const s = createGame({name:'수매 시험', sheet:{level:'30', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  if (id) s.id = id;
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

test('길드 수매: 가장 높은 구역의 지역 재료 하나와 그 아래 구역의 층 보상 · 지역 재료, 값은 상점의 세 배', () => {
  for (const highest of HEIGHTS) {
    // 100층 위는 성문 통과 기록까지 갖춰야 저장 검사를 지나므로, 품목 뽑기만 볼 때는 공략 층만 채운다.
    const s = highest <= 100 ? climber(highest) : createGame({name:'수매 시험'});
    if (highest > 100) s.tower.clearedFloors = Array.from({length:highest}, (_, i) => i + 1);
    const view = guildPurchaseView(s);
    const top = Math.ceil(highest / 10);
    assert.equal(view.offers.length, 3, highest + '층');
    assert.equal(new Set(view.offers.map(o => o.id)).size, 3, '세 품목은 겹치지 않는다');
    assert.deepEqual([view.offers[0].kind, view.offers[0].zoneId], ['지역 재료', 'Z' + String(top).padStart(2, '0')]);
    assert.equal(view.offers[1].kind, '층 완료 보상');
    assert.equal(view.offers[2].kind, '지역 재료');
    for (const offer of view.offers.slice(1)) {
      const zone = Number(offer.zoneId.slice(1));
      assert.ok(top === 1 ? zone === 1 : zone < top, '아래 두 품목은 지나온 구역에서 고른다');
    }
    if (top >= 3) assert.notEqual(view.offers[1].zoneId, view.offers[2].zoneId, '구역이 넉넉하면 서로 다른 구역에서 고른다');
    for (const offer of view.offers) assert.equal(offer.price, offer.shopPrice * 3);
    assert.deepEqual(guildPurchaseView(s), view, '같은 이레에는 다시 봐도 같다');
  }
  assert.deepEqual(guildPurchaseView(createGame({name:'새내기'})).offers, [], '층을 공략하기 전에는 수매 품목이 없다');
  assert.equal(lootBasePrice({zoneId:'Z08', kind:'지역 재료'}), 88);
  assert.equal(lootSellPrice({zoneId:'Z08', kind:'지역 재료'}), 44);
  assert.equal(lootSellPrice({zoneId:'Z07', kind:'층 완료 보상', floor:64}), 53);
  assert.equal(lootBasePrice({id:'item.field.potion'}), null);
});

test('길드 수매: 상점 판매가의 세 배를 받고, 품목마다 이레에 다섯 개까지', () => {
  const s = climber(80);
  const [first, second] = guildPurchaseView(s).offers;
  s.items[first.id] = 7;
  const shop = fieldView(s).sellOffers.find(row => row.id === first.id);
  assert.equal(shop.baseSellPrice, first.shopPrice, '수매 창구가 적는 상점 값은 상점의 기본 판매가와 같다');
  const coins = s.field.coins;
  const text = op(s, {type:'guild-purchase', id:first.id, choice:'3'});
  assert.match(text, new RegExp('수매 창구에 「' + first.name + '」 3개를 올렸다.*' + formatMoney(first.price * 3) + '\\. \\(이번 이레 3/5\\)', 'u'));
  assert.equal(s.field.coins, coins + first.price * 3);
  assert.equal(s.items[first.id], 4);
  assert.deepEqual(s.log.at(-1).guildPurchase, {id:first.id, quantity:3, coins:first.price * 3});
  assert.deepEqual(s.field.guild.purchase, {week:0, sold:{[first.id]:3}});
  let view = guildPurchaseView(s).offers[0];
  assert.deepEqual([view.owned, view.sold, view.left, view.max], [4, 3, 2, 2]);
  assert.throws(() => op(s, {type:'guild-purchase', id:first.id, choice:'3'}), /지금 납품할 수 있는 수는 2개까지야/u);
  op(s, {type:'guild-purchase', id:first.id, choice:'2'});
  assert.equal(s.items[first.id], 2);
  assert.throws(() => op(s, {type:'guild-purchase', id:first.id, choice:'1'}), /이번 이레 수매 한도\(5개\)를 채웠어/u);
  assert.throws(() => op(s, {type:'guild-purchase', id:second.id, choice:'1'}), /가방에 「.+」이 없어/u);
  assert.throws(() => op(s, {type:'guild-purchase', id:'loot.Z01.1', choice:'1'}), /이번 이레에 길드가 사들이는 품목이 아니야/u);
  for (const bad of ['0', '-1', '1.5', 'abc', '']) assert.throws(() => op(s, {type:'guild-purchase', id:first.id, choice:bad}), /납품할 수를 다시 정해 줘|한도/u);
  const loaded = reload(s);
  assert.deepEqual(loaded.field.guild.purchase, {week:0, sold:{[first.id]:PURCHASE_LIMIT}});
});

test('길드 수매: 이레가 지나면 품목과 한도가 새로 붙는다', () => {
  const s = climber(80, 'slot-purchase-week');
  const before = guildPurchaseView(s);
  assert.equal(before.changes, '이레 뒤');
  const first = before.offers[0];
  s.items[first.id] = 9;
  op(s, {type:'guild-purchase', id:first.id, choice:'5'});
  advanceWorldClock(s, 4 * 24 * 60);
  assert.equal(guildPurchaseView(s).changes, '사흘 뒤');
  assert.deepEqual(guildPurchaseView(s).offers.map(o => o.id), before.offers.map(o => o.id));
  advanceWorldClock(s, 3 * 24 * 60);
  const after = guildPurchaseView(s);
  assert.equal(after.week, 1);
  assert.ok(after.offers.every(o => o.sold === 0 && o.left === PURCHASE_LIMIT), '새 이레에는 납품 수가 0부터 다시 센다');
  const weeks = new Set();
  for (let week = 0; week < 12; week++) { weeks.add(purchaseItems(s).map(item => item.id).join(',')); advanceWorldClock(s, 7 * 24 * 60); }
  assert.ok(weeks.size >= 4, '이레마다 품목이 바뀐다');
});

test('길드 수매: 지점 창구에서만 받고, 저장 형식이 어긋나면 거른다', () => {
  const s = climber(30);
  const first = guildPurchaseView(s).offers[0];
  s.items[first.id] = 2;
  setLocation(s, 'forestEntrance');
  assert.throws(() => op(s, {type:'guild-purchase', id:first.id, choice:'1'}), /길드 지점 창구에서만/u);
  const g = {version:s.field.guild.version, stamps:[], route:null, rescue:{enrolled:false, anchorDay:null, active:null, seenPin:null}};
  assert.ok(validGuild({...g, purchase:{week:3, sold:{'loot.Z03.1':5, 'floor-reward.24':1}}}));
  for (const bad of [{week:-1, sold:{}}, {week:1}, {week:1, sold:{'loot.Z03.1':6}}, {week:1, sold:{'item.field.potion':1}}, {week:1, sold:{'loot.Z03.1':0}}, []]) {
    assert.equal(validGuild({...g, purchase:bad}), false, JSON.stringify(bad));
  }
});

test('길드 수매 화면: 게시판 맨 위 묶음에 세 카드, 양피지에서 수를 골라 납품한다', () => {
  const s = climber(80);
  const view = guildCounterView(s);
  const [first, second] = view.purchase.offers;
  s.items[first.id] = 3;
  const board = guildWindowView(s, {tab:'board'});
  assert.ok(board.indexOf('<b>전리품 수매</b><span>길드 수매</span><em>세 품목 · 이레 뒤 바뀜</em>') < board.indexOf('<b>붉은 핀</b>'), '수매 묶음이 게시판 맨 위에 온다');
  assert.equal((board.match(/class="guild-card is-purchase/gu) || []).length, 3);
  assert.match(board, new RegExp('<span class="guild-kind is-named">수매</span><span class="guild-kind">' + first.zoneLabel + '</span><span class="guild-buy-price"><span class="ds-currency tower-money">.*상점 <span class="ds-currency tower-money">', 'u'));
  assert.match(board, /<span>가진 것 <b>3<\/b><\/span><em>납품 <b>0<\/b> \/ 5<\/em>/u);
  assert.match(board, /class="guild-card is-purchase is-idle"/u, '가진 것이 없는 품목은 흐리게 둔다');
  // 고른 것이 없으면 맨 위 수매 품목이 펼쳐지고, 납품할 수는 낼 수 있는 만큼으로 시작한다.
  assert.match(board, new RegExp('aria-label="고른 수매 품목">.*<h3 class="guild-ptitle">「' + first.name + '」</h3>', 'su'));
  assert.match(board, /<dt>길드 값<\/dt><dd><span class="ds-currency tower-money">.*은<\/span><b>1<\/b>.*동<\/span><b>32<\/b>.*<\/dd><dt>상점 값<\/dt><dd><span class="ds-currency tower-money">.*동<\/span><b>44<\/b>.*<\/dd><dt>가진 것<\/dt><dd><b>3<\/b>개<\/dd><dt>이번 수매<\/dt><dd><b>0<\/b> \/ 5<\/dd><dt>바뀌는 날<\/dt><dd>이레 뒤<\/dd>/u);
  assert.match(board, /data-act="guild-qty" data-id="2" aria-label="하나 줄이기">−<\/button><b aria-live="polite">3<\/b><button type="button" data-act="guild-qty" data-id="4" aria-label="하나 늘리기" disabled>\+<\/button>/u);
  assert.match(board, /<span class="guild-buy-sum"><span class="ds-currency tower-money">.*은<\/span><b>3<\/b>.*동<\/span><b>96<\/b>.*<\/span><\/span>/u);
  assert.match(board, new RegExp('data-command="guild-purchase" data-id="' + first.id.replace(/\./gu, '\\.') + '" data-revision="\\d+" data-choice="3"', 'u'));
  const two = guildWindowView(s, {tab:'board', pick:purchasePickId(first.id), quantity:2});
  assert.match(two, /<b aria-live="polite">2<\/b>/u);
  assert.match(two, /<span class="guild-buy-sum"><span class="ds-currency tower-money">.*은<\/span><b>2<\/b>.*동<\/span><b>64<\/b>.*<\/span><\/span>/u);
  assert.match(two, /data-choice="2"/u);
  const none = guildWindowView(s, {tab:'board', pick:purchasePickId(second.id)});
  assert.match(none, /가방에 이 전리품이 없다\./u);
  assert.match(none, /data-command="guild-purchase"[^>]* disabled/u);
  const fresh = createGame({name:'새내기'});
  setLocation(fresh, 'tower0');
  assert.match(guildWindowView(fresh, {tab:'board'}), /아직 길드가 사들일 전리품이 없다\./u);
  const css = readFileSync(new URL('../dist/ui/guild.css', import.meta.url), 'utf8');
  assert.match(css, /\.guild-buy-step \{ display:inline-flex; align-items:center; border:1px solid var\(--gw-ink\); \}/u);
});
