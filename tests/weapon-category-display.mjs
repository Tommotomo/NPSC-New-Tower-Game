import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {fieldView, grantDynamicItem} from '../dist/game/field-kit.js';
import {weaponTypeLabel, itemSubcategoryLabel, wearSlot} from '../dist/game/equipment.js';
import {weaponStockItems} from '../dist/game/weapon-stock-catalog.js';
import {allSpecialtyItems} from '../dist/game/specialty-catalog.js';
import {labItems} from '../dist/game/lab-data.js';
import {inventoryEntries, filterInventory} from '../dist/game/inventory.js';
import {porchSlotKey, settleGateNotes} from '../dist/game/gate-notes.js';
import {catSignFloors} from '../dist/game/cats.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

test('every catalog weapon (basic, upgraded, special, and lab boss) resolves a concrete weapon category', () => {
  const catalogWeapons = [...weaponStockItems, ...allSpecialtyItems, ...labItems]
    .filter(item => wearSlot(item) === 'weapon');
  assert.ok(catalogWeapons.length >= 140);
  for (const item of catalogWeapons) {
    const type = weaponTypeLabel(item);
    assert.ok(type, `${item.id} (${item.name}) must have a weapon category`);
    assert.equal(itemSubcategoryLabel(item, '무기'), `무기 · ${type}`);
  }
  assert.equal(weaponTypeLabel(allSpecialtyItems.find(i => i.id === 'item.gear.nebula-blade')), '한손검');
  assert.equal(weaponTypeLabel(allSpecialtyItems.find(i => i.id === 'item.gear.crimson-blade')), '대검');
  assert.equal(weaponTypeLabel(allSpecialtyItems.find(i => i.id === 'item.gear.captain-sabre')), '세이버');
  assert.equal(weaponTypeLabel(allSpecialtyItems.find(i => i.id === 'item.gear.lotus-staff')), '지팡이');
  assert.equal(weaponTypeLabel(labItems.find(i => i.id === 'item.lab.velua-rapier')), '레이피어');
  assert.equal(weaponTypeLabel({name: '강철 장검', category: '장비', subcategory: '무기'}), '장검');
  assert.equal(weaponTypeLabel({name: '성문 사슬 조끼', category: '장비', subcategory: '방어구'}), '');
});

test('shop tiles, buy inspector, sell tab, and blacksmith show weapon categories clearly', () => {
  const s = createGame({name: '상점 무기 분류 검수'});
  s.place = 'tower0';
  s.items['item.weapon.rare.수정구'] = 1;
  s.items['item.gear.nebula-blade'] = 1;
  const longsword = grantDynamicItem(s, {
    name: '강철 장검',
    category: '장비',
    subcategory: '무기',
    description: '잘 벼린 원정용 장검.',
  });

  // Town special shop (성운석 길드 명검 -> 무기 · 한손검)
  const specialHtml = fieldKitPanel(s, 'shop', {shopId: 'special', selectedShopItem: 'item.gear.nebula-blade'});
  assert.match(specialHtml, /class="kit-tile-sub">무기 · 한손검<\/span>/);
  assert.match(specialHtml, /class="kit-inspector-meta"><span>장비 · 무기 · 한손검<\/span>/);

  // Town equipment shop (fixed weapon + daily weapons)
  const equipHtml = fieldKitPanel(s, 'shop', {shopId: 'equipment'});
  const equipOffers = fieldView(s).townShops.find(shop => shop.id === 'equipment').offers;
  for (const offer of equipOffers.filter(item => wearSlot(item) === 'weapon')) {
    const type = weaponTypeLabel(offer);
    assert.ok(equipHtml.includes(`class="kit-tile-sub">무기 · ${type}</span>`), `shop tile missing ${type} for ${offer.name}`);
  }

  // Shop sell tab shows weapon categories on tiles & sell inspector
  const sellOrbHtml = fieldKitPanel(s, 'shop', {shopId: 'equipment', tradeMode: 'sell', selectedShopItem: 'item.weapon.rare.수정구'});
  assert.match(sellOrbHtml, /class="kit-tile-sub">무기 · 수정구<\/span>/);
  assert.match(sellOrbHtml, /class="kit-inspector-meta"><span>무기 · 수정구 · 보유 1개<\/span>/);

  const sellSwordHtml = fieldKitPanel(s, 'shop', {shopId: 'equipment', tradeMode: 'sell', selectedShopItem: longsword.id});
  assert.match(sellSwordHtml, /class="kit-tile-sub">무기 · 장검<\/span>/);
  assert.match(sellSwordHtml, /class="kit-inspector-meta"><span>무기 · 장검 · 보유 1개<\/span>/);

  // Blacksmith inside shop tab
  const smithHtml = fieldKitPanel(s, 'shop', {shopId: 'blacksmith'});
  assert.match(smithHtml, /무기 · 수정구/);
  assert.match(smithHtml, /무기 · 한손검/);
  assert.match(smithHtml, /무기 · 장검/);
});

test('bag grid/list rows, bag detail dock, sidebar notebook, and search support weapon categories', () => {
  const s = createGame({name: '가방 무기 분류 검수'});
  s.items['item.weapon.refined.수정구'] = 1;
  s.items['item.gear.nebula-blade'] = 1;
  s.items['item.lab.velua-rapier'] = 1;
  const longsword = grantDynamicItem(s, {
    name: '은빛 장검',
    category: '장비',
    subcategory: '무기',
    description: '가늘고 단단한 은빛 장검.',
  });

  // Grid & list views in field-kit bag
  for (const layout of ['grid', 'list']) {
    const orbBag = fieldKitPanel(s, 'bag', {selectedItem: 'item.weapon.refined.수정구', inventory: {layout}});
    assert.match(orbBag, /<small>무기 · 수정구<\/small>/);
    assert.match(orbBag, /class="kit-dock-cat">장비 · 무기 · 수정구<\/span>/);

    const swordBag = fieldKitPanel(s, 'bag', {selectedItem: longsword.id, inventory: {layout}});
    assert.match(swordBag, /<small>무기 · 장검 · 장면에서 얻음<\/small>/);
    assert.match(swordBag, /class="kit-dock-cat">장비 · 무기 · 장검<\/span>/);

    const nebulaBag = fieldKitPanel(s, 'bag', {selectedItem: 'item.gear.nebula-blade', inventory: {layout}});
    assert.match(nebulaBag, /<small>무기 · 한손검<\/small>/);
    assert.match(nebulaBag, /class="kit-dock-cat">장비 · 무기 · 한손검<\/span>/);
  }

  // Sidebar status notebook bag & gear panel
  const railBag = renderStatusNotebook(s, 'bag', {bagItem: 'item.weapon.refined.수정구'});
  assert.match(railBag, /class="item-cat-sub">무기 · 수정구<\/span>/);
  const railGear = renderStatusNotebook(s, 'gear');
  assert.match(railGear, /수정구/);
  assert.match(railGear, /장검/);

  // Searching by weapon category finds items whose name omits that category word
  const rows = inventoryEntries(s, fieldView(s));
  assert.ok(filterInventory(rows, {search: '한손검'}).some(i => i.id === 'item.gear.nebula-blade'));
  assert.ok(filterInventory(rows, {search: '레이피어'}).some(i => i.id === 'item.lab.velua-rapier'));
  assert.ok(filterInventory(rows, {search: '수정구'}).some(i => i.id === 'item.weapon.refined.수정구'));
  assert.ok(filterInventory(rows, {search: '장검'}).some(i => i.id === longsword.id));

  // Save integrity remains completely untouched
  const before = structuredClone({items: s.items, dynamicItems: s.field.dynamicItems});
  const loaded = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual({items: loaded.items, dynamicItems: loaded.field.dynamicItems}, before);
});

test('porch Mago cart displays weapon categories for rare/special weapons', () => {
  const s = createGame({name: '마고 무기 분류 검수'});
  s.id = 'porch-weapon-cat-test';
  s.clock = {startDate: '2026-12-11', elapsedMinutes: 0};
  s.place = 'tower0';
  const floors = Array.from({length: 24}, (_, i) => i);
  s.visited = [...new Set([...s.visited, 'bellgate', ...floors.map(i => 'tower' + i)])];
  s.discovered = [...new Set([...s.discovered, ...s.visited])];
  Object.assign(s.tower, {
    activeFloor: 0, highestFloor: 23, exploredFloors: floors,
    clearedFloors: floors.filter(i => i <= 22), observedFloors: floors.filter(i => i > 0 && i <= 22), hornObserved: true,
  });
  s.tower.cats.signs = catSignFloors(s.id);
  settleGateNotes(s);
  const key = porchSlotKey(s);
  s.tower.yard.gate.lastSlotKey = key;
  s.tower.yard.gate.guests = [{person: '마고', rare: true, seat: 'G', mood: 'star', done: {}, arrivedSlot: key}];

  const weaponOffer = fieldView(s).mago.offers.find(item => wearSlot(item) === 'weapon');
  assert.ok(weaponOffer, 'porch Mago should carry at least one masterwork weapon');
  const type = weaponTypeLabel(weaponOffer);
  assert.ok(type);
  const html = fieldKitPanel(s, 'shop', {shopId: 'mago', selectedShopItem: weaponOffer.id});
  assert.match(html, new RegExp(`class="kit-tile-sub">무기 · ${type}</span>`));
  assert.match(html, new RegExp(`class="kit-inspector-meta"><span>장비 · 무기 · ${type}</span>`));
});
