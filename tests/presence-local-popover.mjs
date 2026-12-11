import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';

function gameWith(count) {
  const state = createGame({name:'시험자'});
  const names = castCanon.slice(3, 3 + count).map(person => person.name);
  state.scenePeople = [...names];
  state.encounter = names[Math.min(1, names.length - 1)];
  return {state, names};
}

function render(state, theme) {
  const saved = globalThis.document;
  globalThis.document = {documentElement:{dataset:{visualTheme:theme}}};
  try { return renderPresenceIntelPanel(state); }
  finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
}

const columnCards = html => html.split('<div class="presence-local-pop"')[0];
const popupPart = html => html.split('<div class="presence-local-pop"')[1] || '';
const names = html => [...html.matchAll(/class="presence-name">([^<]+)</gu)].map(match => match[1]);

test('리뉴얼 2안: 현장 인물이 2~5명이면 초상 선택 줄과 고른 1명의 상세·행동(파티 맺기·동행 끝내기)을 보인다', () => {
  const {state, names: people} = gameWith(4);
  const html = render(state, 'd3');
  assert.match(html, /<div class="presence-local-head"><span class="presence-local-title">이곳의 인물<\/span><span class="presence-local-count"><b>4<\/b>명<\/span><\/div>/u);
  assert.match(html, /<div class="presence-picker d3-only" role="group" aria-label="이곳의 인물 선택">/u);
  const picks = [...html.matchAll(/class="presence-pick"[^>]*data-person="([^"]+)"[^>]*aria-pressed="(true|false)"/gu)];
  assert.equal(picks.length, 4);
  assert.equal(picks[0][1], state.encounter, '초상 선택 첫 자리는 대화 중인 인물');
  assert.equal(picks[0][2], 'true', '대화 중인 인물이 기본 선택된다');
  assert.match(html, /<div class="presence-local-pop" id="presence-local-pop" popover role="dialog"/u);

  const column = columnCards(html);
  const picked = [...column.matchAll(/<article class="presence-card is-picked"[^>]*>\s*<details[^>]*data-presence-person="([^"]+)"/gu)].map(match => match[1]);
  assert.deepEqual(picked, [state.encounter], '선택된 1명만 칸에 남는다');
  const hidden = [...column.matchAll(/<article class="presence-card is-overflow"[^>]*>\s*<details[^>]*data-presence-person="([^"]+)"/gu)].map(match => match[1]);
  assert.deepEqual(new Set(hidden), new Set(people.filter(name => name !== state.encounter)), '선택되지 않은 인물은 숨긴다');
  assert.equal(names(column).length, 4, '좁은 화면에서는 칸 카드가 그대로 쓰이므로 모두 그린다');
  assert.match(column, /class="ds-btn-group presence-action-row" data-layout="equal" data-presence-actions>[^]*?파티 맺기[^]*?data-command="dismiss"[^]*?동행 끝내기/u);

  const popup = names(popupPart(html));
  assert.equal(popup.length, 4);
  assert.equal(popup[0], state.encounter, '팝업 첫 줄은 대화 중인 인물');
  assert.deepEqual(new Set(popup), new Set(people));
  assert.match(popupPart(html), /id="presence-info-pop-0"/u, '팝업 카드는 칸 카드와 다른 id를 쓴다');
  assert.match(popupPart(html), /data-act="party-change"[^>]*data-command="join"|data-command="join"[^>]*data-act="party-change"/u, '팝업 카드에서도 파티 맺기를 할 수 있다');
  assert.match(popupPart(html), /data-act="party-change"[^>]*data-command="dismiss"|data-command="dismiss"[^>]*data-act="party-change"/u, '팝업 카드에서도 동행 끝내기를 할 수 있다');
});

test('리뉴얼 2안: 현장 인물이 한 명이면 초상 선택 줄 없이 단일 행과 팝업을 둔다', () => {
  const {state, names: people} = gameWith(1);
  const html = render(state, 'd3');
  assert.match(html, /presence-local-head/u);
  assert.doesNotMatch(html, /presence-picker|presence-local-more|presence-strip-more|is-overflow/u);
  // 오른쪽 칸(1안)은 카드를 얼굴 한 줄로 접으므로, 한 명뿐이어도 팝업에서 파티 맺기를 한다.
  assert.match(html, new RegExp('<div class="presence-strip d3-only" role="group" aria-label="곁에 있는 이들 1명"><span class="presence-strip-count">곁에 <b>1</b></span><button type="button" class="presence-chip" popovertarget="presence-local-pop" aria-haspopup="dialog" aria-label="' + people[0] + ' · 곁에 있는 이들 보기">', 'u'));
  assert.deepEqual(names(popupPart(html)), people);
});

test('리뉴얼 2안: 6명 이상이면 머리줄에 「모두 보기」가 생기고, 얼굴 한 줄에는 둘까지와 「외 N명」을 둔다', () => {
  const {state, names: people} = gameWith(6);
  const html = render(state, 'd3');
  const strip = html.slice(html.indexOf('<div class="presence-strip'), html.indexOf('<div class="presence-local-head">'));
  const faces = [...strip.matchAll(/class="presence-chip-name">([^<]+)</gu)].map(match => match[1]);
  assert.deepEqual(faces, [state.encounter, people.find(name => name !== state.encounter)], '첫 얼굴은 대화 중인 인물');
  assert.match(strip, /class="presence-strip-more" popovertarget="presence-local-pop" aria-haspopup="dialog" aria-label="곁에 있는 이들 6명 모두 보기">외 <b>4<\/b>명/u);
  assert.match(html, /popovertarget="presence-local-pop"[^>]*aria-label="이곳의 인물 6명 모두 보기"><b>6<\/b>명 · 모두 보기/u);
  const column = columnCards(html);
  assert.equal([...column.matchAll(/<article class="presence-card is-picked"/gu)].length, 1);
  assert.equal([...column.matchAll(/<article class="presence-card is-overflow"/gu)].length, 5);
  // 예전 화면에는 얼굴 한 줄과 초상 선택 줄을 만들지 않는다.
  assert.doesNotMatch(render(state, 'classic'), /presence-strip|presence-picker/u);
});

test('예전 화면은 현장 인물을 모두 나열하고 팝업을 만들지 않는다', () => {
  const {state} = gameWith(4);
  const html = render(state, 'classic');
  assert.doesNotMatch(html, /presence-local-head|presence-picker|presence-local-pop|is-overflow/u);
  assert.equal(names(html).length, 4);
});

test('리뉴얼 2안: pickedName을 지정하면 해당 인물이 선택 상태로 유지된다', () => {
  const {state, names: people} = gameWith(5);
  const pickedTarget = people[3];
  const saved = globalThis.document;
  globalThis.document = {documentElement:{dataset:{visualTheme:'d3'}}};
  let html;
  try { html = renderPresenceIntelPanel(state, {pickedName: pickedTarget}); }
  finally {
    if (saved === undefined) delete globalThis.document;
    else globalThis.document = saved;
  }
  const column = columnCards(html);
  const pickedCard = [...column.matchAll(/<article class="presence-card is-picked"[^>]*>\s*<details[^>]*data-presence-person="([^"]+)"/gu)].map(match => match[1]);
  assert.deepEqual(pickedCard, [pickedTarget]);
  assert.match(column, new RegExp(`class="presence-pick"[^>]*data-person="${pickedTarget}"[^>]*aria-pressed="true"`, 'u'));
});
