import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createGame} from '../dist/game/engine.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldCommand, fieldKitPanel, syncShopBuyControls} from '../dist/ui/field-kit.js';
import {dsBindSteppers, dsQtyAction, dsStepper, dsSyncStepper} from '../dist/ui/shared.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeMockStepper({value = 1, min = 1, max = 10, step = 1, disabled = false} = {}) {
  const attrs = {'aria-valuenow': String(value)};
  const events = [];
  const input = {
    value: String(value),
    disabled,
    selected: false,
    select() { this.selected = true; },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    closest(sel) {
      if (sel === '.ds-stepper__input') return input;
      if (sel === '[data-ds-stepper]') return stepper;
      return null;
    },
  };
  const dec = {
    disabled: disabled || value <= min,
    dataset: {dsStepperStep: '-1'},
    closest(sel) {
      if (sel === '[data-ds-stepper-step]') return dec;
      if (sel === '[data-ds-stepper]') return stepper;
      return null;
    },
  };
  const inc = {
    disabled: disabled || value >= max,
    dataset: {dsStepperStep: '1'},
    closest(sel) {
      if (sel === '[data-ds-stepper-step]') return inc;
      if (sel === '[data-ds-stepper]') return stepper;
      return null;
    },
  };
  const stepper = {
    dataset: {min: String(min), max: String(max), step: String(step)},
    classList: {contains: cls => disabled && cls === 'is-disabled'},
    querySelector(sel) {
      if (sel === '.ds-stepper__input') return input;
      if (sel === '.ds-stepper__dec') return dec;
      if (sel === '.ds-stepper__inc') return inc;
      return null;
    },
    dispatchEvent(evt) { events.push(evt); return true; },
  };
  return {stepper, input, dec, inc, events};
}

test('dsStepper and dsQtyAction render numeric stepper with boundary disabled states and uniform sizing', () => {
  const atMin = dsStepper({value: 0, min: 1, max: 5, size: 'sm'});
  assert.match(atMin, /class="ds-stepper ds-stepper--sm"/u);
  assert.match(atMin, /value="1"/u);
  assert.match(atMin, /aria-valuemin="1" aria-valuemax="5" aria-valuenow="1"/u);
  assert.match(atMin, /ds-stepper__dec"[^>]*disabled/u);
  assert.doesNotMatch(atMin, /ds-stepper__inc"[^>]*disabled/u);

  const atMax = dsStepper({value: 99, min: 1, max: 4, size: 'lg'});
  assert.match(atMax, /class="ds-stepper ds-stepper--lg"/u);
  assert.match(atMax, /value="4"/u);
  assert.match(atMax, /ds-stepper__inc"[^>]*disabled/u);
  assert.doesNotMatch(atMax, /ds-stepper__dec"[^>]*disabled/u);

  const blocked = dsStepper({value: 1, min: 1, max: 5, disabled: true});
  assert.match(blocked, /class="ds-stepper is-disabled"/u);
  assert.match(blocked, /ds-stepper__dec"[^>]*disabled/u);
  assert.match(blocked, /ds-stepper__inc"[^>]*disabled/u);
  assert.match(blocked, /class="ds-stepper__input ds-num"[^>]*disabled/u);

  const pair = dsQtyAction({
    size: 'md',
    stepper: {value: 3, min: 1, max: 9, size: 'sm'},
    button: {label: '3개 구매', variant: 'primary', size: 'lg'},
  });
  assert.match(pair, /data-ds-qty-action/u);
  assert.match(pair, /class="ds-stepper"/u);
  assert.match(pair, /class="ds-btn ds-btn--primary ds-btn--md"/u);
});

test('dsSyncStepper and dsBindSteppers handle direct numeric input, clamping, arrows, and focus select', () => {
  const {stepper, input, dec, inc, events} = makeMockStepper({value: 2, min: 1, max: 5, step: 1});
  const listeners = new Map();
  const mockRoot = {
    addEventListener(type, fn) { listeners.set(type, fn); },
  };
  dsBindSteppers(mockRoot);

  // Focusing the middle input selects its text for direct typing
  listeners.get('focusin')({target: input});
  assert.equal(input.selected, true);

  // Clicking + increments to 3
  listeners.get('click')({target: inc});
  assert.equal(input.value, '3');
  assert.equal(events.at(-1).detail.value, 3);
  assert.equal(events.at(-1).detail.source, 'step');

  // Typing non-digits + over-max clamps immediately to 5 and disables +
  input.value = '99abc';
  listeners.get('input')({target: input});
  assert.equal(input.value, '5');
  assert.equal(inc.disabled, true);
  assert.equal(dec.disabled, false);
  assert.equal(events.at(-1).detail.value, 5);

  // Clearing while typing keeps input empty temporarily, then blur commits to min (1)
  input.value = '';
  listeners.get('input')({target: input});
  assert.equal(input.value, '');
  assert.equal(events.at(-1).detail.value, 1);
  assert.equal(events.at(-1).detail.committed, false);

  listeners.get('focusout')({target: input});
  assert.equal(input.value, '1');
  assert.equal(dec.disabled, true);
  assert.equal(inc.disabled, false);
  assert.equal(events.at(-1).detail.committed, true);

  // ArrowUp / ArrowDown step quantity cleanly
  let prevented = false;
  listeners.get('keydown')({target: input, key: 'ArrowUp', preventDefault() { prevented = true; }});
  assert.equal(prevented, true);
  assert.equal(input.value, '2');
  assert.equal(events.at(-1).detail.source, 'key');

  assert.equal(dsSyncStepper(stepper, '4', {commit: true, emit: false}), 4);
  assert.equal(input.getAttribute('aria-valuenow'), '4');
});

test('shop buy inspector replaces 5개/1개 split buttons with stepper-attached buy button and live price sync', () => {
  const state = createGame({name: '단비'});
  state.place = 'redforge';
  state.field.coins = 5000;
  const view = fieldView(state);
  const store = view.townShops.find(s => s.offers.some(o => o.maxBuyable >= 6));
  assert.ok(store);
  const offer = store.offers.find(o => o.maxBuyable >= 6);

  const htmlDefault = fieldKitPanel(state, 'shop', {shopId: store.id, selectedShopItem: offer.id});
  assert.match(htmlDefault, /data-ds-qty-action/u);
  assert.match(htmlDefault, /data-ds-stepper/u);
  assert.match(htmlDefault, /class="ds-stepper__input ds-num"[^>]*value="1"/u);
  assert.match(htmlDefault, /1개 구매/u);
  assert.doesNotMatch(htmlDefault, /5개 구매/u, 'default shop inspector must no longer render a separate 5개 구매 button');
  assert.equal((htmlDefault.match(/class="[^"]*kit-buy-submit\b/gu) || []).length, 1);

  const htmlFour = fieldKitPanel(state, 'shop', {shopId: store.id, selectedShopItem: offer.id, shopQty: 4});
  assert.match(htmlFour, /value="4"/u);
  assert.match(htmlFour, /data-quantity="4"/u);
  assert.match(htmlFour, /4개 구매/u);

  // fieldCommand reads live numeric value from enclosing stepper and clamps to [min, max]
  const mockStepper = {
    dataset: {min: '1', max: String(offer.maxBuyable)},
    querySelector: sel => (sel === '.ds-stepper__input' ? {value: '3'} : null),
  };
  const mockButton = {
    closest: sel => (sel === '[data-ds-qty-action]' ? {querySelector: () => mockStepper} : null),
  };
  const cmd = fieldCommand({
    command: 'town-buy',
    id: offer.id,
    revision: String(state.field.revision),
    shopPlace: state.place,
    shopId: store.id,
    tradeDay: String(view.tradeDay),
    quantity: '1',
  }, mockButton);
  assert.equal(cmd.quantity, 3);

  const coinsBefore = state.field.coins;
  performFieldAction(state, cmd);
  assert.equal(state.field.coins, coinsBefore - offer.price * 3);

  // syncShopBuyControls updates button label, dataset.quantity, aria-label, and discounted total price
  const labelEl = {textContent: '1개 구매'};
  const submitAttrs = {};
  const submitEl = {
    dataset: {quantity: '1'},
    querySelector: sel => (sel === '.ds-btn__label' ? labelEl : null),
    setAttribute(k, v) { submitAttrs[k] = v; },
  };
  const priceEl = {innerHTML: ''};
  const foot = {
    dataset: {
      unitPrice: '128',
      unitBasePrice: '160',
      hasDiscount: 'true',
      itemName: '오로라 수정구',
    },
    querySelector(sel) {
      if (sel === '.kit-buy-submit') return submitEl;
      if (sel === '[data-shop-total-price]') return priceEl;
      return null;
    },
  };
  const stepperNode = {
    dataset: {min: '1', max: '10'},
    closest: sel => (sel === '[data-shop-buy-host]' ? foot : null),
  };
  syncShopBuyControls(stepperNode, 4);
  assert.equal(submitEl.dataset.quantity, '4');
  assert.equal(labelEl.textContent, '4개 구매');
  assert.equal(submitAttrs['aria-label'], '오로라 수정구 · 4개 구매');
  assert.match(priceEl.innerHTML, /<s class="kit-price-orig dossier-mono">은 6 · 동 40<\/s>/u);
  assert.match(priceEl.innerHTML, /data-unit="silver"[^>]*>.*?<b>5<\/b>/u);
  assert.match(priceEl.innerHTML, /data-unit="copper"[^>]*>.*?<b>12<\/b>/u);

  // Blocked offer disables both stepper and purchase button
  state.field.coins = 0;
  const blockedHtml = fieldKitPanel(state, 'shop', {shopId: store.id, selectedShopItem: offer.id});
  assert.match(blockedHtml, /class="ds-stepper is-disabled kit-buy-stepper"/u);
  assert.match(blockedHtml, /kit-buy-submit"[^>]*disabled/u);
});

test('dungeon entrance shop uses stepper-attached single purchase button', () => {
  const state = createGame({name: '길별'});
  advanceScene(state, {kind: 'move', place: 'tower0', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'discover', discovery: 'tower0-register', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'move', place: 'forestEntrance', expectedTurn: state.turn}, false);
  state.field.coins = 300;
  const html = fieldKitPanel(state, 'shop', {shopId: 'dungeon', selectedShopItem: 'item.dungeon.fork', shopQty: 2});
  assert.match(html, /data-ds-qty-action/u);
  assert.match(html, /data-command="dungeon-buy"/u);
  assert.match(html, /data-quantity="2"/u);
  assert.match(html, /2개 구매/u);
});

test('design guide portal and DESIGN-SYSTEM.md document .ds-stepper and .ds-qty-action', () => {
  const guideJs = readFileSync(join(root, 'dist/ui/design-guide.js'), 'utf8');
  assert.match(guideJs, /dsStepper/u);
  assert.match(guideJs, /dsQtyAction/u);
  assert.match(guideJs, /dsBindSteppers/u);
  assert.match(guideJs, /guide-shop-qty-demo/u);
  assert.match(guideJs, /10\. 상점 수량 구매/u);

  const specMd = readFileSync(join(root, 'docs/DESIGN-SYSTEM.md'), 'utf8');
  assert.match(specMd, /\.ds-stepper/u);
  assert.match(specMd, /\.ds-qty-action/u);

  // Ensure unlayered D-3 global input overrides exclude .ds-stepper__input
  const d3Css = readFileSync(join(root, 'dist/ui/d3-theme.css'), 'utf8');
  assert.match(d3Css, /:not\(\.floor-map__search,\.ds-input,\.ds-select,\.ds-stepper__input\)/u);
});
