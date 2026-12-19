import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {HOME_CITY_IDS} from '../dist/game/home-city.js';
import {CONTINENTS, continentOf} from '../dist/game/continents-data.js';
import {stationeryPrint} from '../dist/ui/mail-stationery.js';
import {createGame} from '../dist/game/engine.js';
import {composeMail, computeDelivery, dispatchDraftMail, mailState, mailStationeryId} from '../dist/game/mail.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {seedTrust} from './support/mail-trust.mjs';

const towns = ['tower0', ...HOME_CITY_IDS];
const message = {to: '남라온', toKind: 'fixed', text: '아침에 부두에서 본 새가 생각나서 짧게 안부를 전해요.'};
const start = () => createGame({name: '서연'}, {firstMeeting: message.to});
const outbox = state => bookPageFour(state, {mailUI: {box: 'outbox'}});

test('본대륙과 해외 여섯 대륙 43곳은 서로 다른 그림 파일을 쓰고, 무지에는 그림이 없다', () => {
  const pictures = new Set();
  for (const id of towns) {
    const html = stationeryPrint(id);
    const src = './assets/mail/stationery/' + id + '.webp';
    assert.ok(html.includes('src="' + src + '"'), id);
    assert.doesNotMatch(html, /<svg/u);
    const bytes = readFileSync(new URL('../dist/' + src, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    pictures.add(bytes.toString('base64'));
  }
  assert.equal(pictures.size, 43);
  assert.doesNotMatch(stationeryPrint('plain'), /<svg|<img/u);
});

test('새 편지는 일반 편지지로 시작하고 어느 마을의 고급 편지지를 골라도 1닢을 더 낸다', () => {
  const state = start();
  mailState(state);
  const before = structuredClone(state);
  const render = compose => bookPageFour(state, {mailUI: {mode: 'compose', compose}});
  const picker = html => {
    const select = html.match(/<select\b[^>]*data-mail-field="stationery"[^>]*>([\s\S]*?)<\/select>/u)?.[1] || '';
    const options = select.match(/<option\b[^>]*>/gu) || [];
    const value = tag => tag.match(/value="([^"]+)"/u)?.[1];
    return {ids: options.map(value), selected: options.filter(tag => /\sselected\b/u.test(tag)).map(value)};
  };
  const initial = render(message);
  assert.match(initial, /<\/textarea>[\s\S]*?class="cb-paper-picker"[\s\S]*?data-mail-char-count/u);
  assert.match(initial, /data-short-label="일반 무지" selected>일반 무지 · 추가 비용 없음/u);
  assert.match(initial, /data-short-label="종문성 \+1닢">종문성 · 황동 종과 보리 \(\+1닢\)/u);
  const groups = [...initial.matchAll(/<optgroup label="([^"]+) · 고급 편지지">([\s\S]*?)<\/optgroup>/gu)];
  assert.equal(groups.length, Object.keys(CONTINENTS).length);
  for (const {id, name} of Object.values(CONTINENTS)) {
    const content = groups.find(g => g[1] === name)?.[2] || '';
    const values = [...content.matchAll(/<option value="([^"]+)"/gu)].map(m => m[1]);
    assert.deepEqual(values.sort(), towns.filter(town => continentOf(town) === id).sort());
  }
  const options = picker(initial);
  assert.deepEqual(options.ids.sort(), ['plain', ...towns].sort());
  assert.deepEqual(options.selected, ['plain']);
  assert.match(render(message), /부치기 · 동 1/u);
  assert.doesNotMatch(render({...message, stationery:'promisehold'}), /약속의 땅|폐성당|성구실/u);
  for (const stationery of [...towns, 'plain']) {
    const compose = Object.freeze({...message, stationery});
    const html = render(compose);
    assert.equal(mailStationeryId(stationery), stationery);
    assert.deepEqual(picker(html).selected, [stationery]);
    assert.ok(html.includes('data-stationery="' + stationery + '"'), stationery);
    assert.equal(html.includes('class="cb-paper-art"'), stationery !== 'plain', stationery);
    const quote = computeDelivery(state, compose);
    assert.equal(quote.stationeryFee, stationery === 'plain' ? 0 : 1);
    assert.equal(quote.fee, 1 + quote.stationeryFee);
    assert.ok(html.includes(`부치기 · 동 ${quote.fee}`), stationery);
    if (quote.stationeryFee) assert.match(html, /고급 편지지 동 1/u);  // v2.4: UI 재화는 중립 표기(「N닢」 금지)
    assert.ok(html.includes(message.text));
  }
  assert.deepEqual(state, before);
});

test('고급 편지지 추가 비용은 한 번만 받고 원문과 선택한 종이는 백업에 남는다', () => {
  const state = start();
  const local = composeMail(structuredClone(state), message).entry;
  assert.equal(local.stationery, 'plain');
  assert.equal(local.stationeryFee, 0);
  const balance = state.field.coins;
  const sent = composeMail(state, {...message, stationery: 'bandar-kaya'});
  assert.equal(sent.sent, true);
  assert.equal(sent.entry.fee, local.fee + 1);
  assert.equal(sent.entry.arriveAt, local.arriveAt);
  assert.equal(state.field.coins, balance - sent.entry.fee);
  const restored = importGameBackup(exportGameBackup(state));
  const [entry] = mailState(restored).outbox;
  assert.equal(entry.text, message.text);
  assert.equal(entry.stationery, 'bandar-kaya');
  assert.equal(entry.stationeryFee, 1);
  assert.equal(restored.field.coins, state.field.coins);
  assert.match(outbox(restored), /data-stationery="bandar-kaya"/u);
  assert.match(outbox(restored), /class="cb-paper-art"/u);
});

test('보통편만 낼 수 있을 때 고급 편지지를 거절해도 소지금과 동봉품이 그대로 남는다', () => {
  const state = start();
  const item = 'item.gift.wildflower';
  state.items[item] = 1;
  state.field.coins = 1;
  const compose = {...message, stationery: 'bellgate', extras: {item}};
  assert.throws(() => composeMail(state, compose), /우편 삯/u);
  assert.equal(state.field.coins, 1);
  assert.equal(state.items[item], 1);
  assert.equal(mailState(state).outbox.length, 0);
  assert.equal(composeMail(state, {...compose, stationery: 'plain'}).sent, true);
  assert.equal(state.field.coins, 0);
});

test('쿠두니 특급과 할인된 원새벽 특급도 편지지 1닢을 따로 받는다', () => {
  for (const [to, base] of [['미리암', 12], ['원새벽', 5]]) {
    const state = createGame({name: '서연'}, {firstMeeting: to});
    if (to === '원새벽') seedTrust(state, to, 35);
    state.field.coins = base + 1;
    const options = {...message, to, express: true};
    assert.equal(computeDelivery(state, options).fee, base);
    const {entry} = composeMail(state, {...options, stationery: 'snowcrest'});
    assert.equal(entry.fee, base + 1);
    assert.equal(entry.stationeryFee, 1);
    assert.equal(state.field.coins, 0);
  }
});

test('탑에서 보관은 무료이며 실제 발송 시 거점 삯과 편지지 값을 한 번만 낸다', () => {
  const state = start();
  state.place = 'tower5';
  state.field.coins = 0;
  assert.equal(composeMail(structuredClone(state), message).entry.stationery, 'plain');
  const {entry} = composeMail(state, {...message, stationery: 'snowcrest'});
  assert.equal(entry.status, 'draft');
  assert.equal(state.field.coins, 0);
  assert.match(outbox(state), /data-stationery="snowcrest"/u);
  state.scenePeople = ['마고'];
  state.field.coins = 3;
  assert.equal(computeDelivery(state, entry).fee, 4);
  assert.throws(() => dispatchDraftMail(state, entry.id), /우편 삯/u);
  assert.equal(entry.status, 'draft');
  assert.equal(state.field.coins, 3);
  state.field.coins = 4;
  const sent = dispatchDraftMail(state, entry.id);
  assert.equal(sent.fee, 4);
  assert.equal(sent.stationeryFee, 1);
  assert.equal(state.field.coins, 0);
  assert.equal(sent.stationery, 'snowcrest');
  assert.match(outbox(state), /data-stationery="snowcrest"/u);
  assert.throws(() => dispatchDraftMail(state, entry.id), /보관된 편지/u);
});

test('옛 편지나 잘못된 편지지 값은 무지로 표시하고 입력값을 마크업으로 쓰지 않는다', () => {
  const invalid = 'bellgate"><i data-invalid-paper>';
  for (const value of [undefined, null, 'constructor', invalid, ['bellgate']]) {
    assert.equal(mailStationeryId(value), 'plain');
  }
  const state = start();
  const compose = {...message, stationery: invalid};
  const preview = bookPageFour(state, {mailUI: {mode: 'compose', compose}});
  assert.match(preview, /data-stationery="plain"/u);
  assert.doesNotMatch(preview, /data-invalid-paper/u);
  const {entry} = composeMail(state, compose);
  assert.equal(entry.stationery, 'plain');
  assert.equal(entry.stationeryFee, 0);
  assert.equal(entry.fee, 1);
  for (const value of [undefined, invalid]) {
    if (value === undefined) delete entry.stationery;
    else entry.stationery = value;
    const restored = importGameBackup(exportGameBackup(state));
    const html = outbox(restored);
    assert.match(html, /data-stationery="plain"/u);
    assert.doesNotMatch(html, /data-invalid-paper|class="cb-paper-art"/u);
  }
});
