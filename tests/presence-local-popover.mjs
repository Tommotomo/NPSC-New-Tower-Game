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

test('리뉴얼: 현장 인물이 여럿이면 칸에는 대화 중인 인물만 두고, 인원수와 팝업으로 전원을 보인다', () => {
  const {state, names: people} = gameWith(4);
  const html = render(state, 'd3');
  assert.match(html, /<div class="presence-local-head"><span class="presence-local-title">이곳의 인물<\/span>/u);
  assert.match(html, /popovertarget="presence-local-pop"[^>]*aria-label="이곳의 인물 4명 모두 보기"><b>4<\/b>명 · 모두 보기/u);
  assert.match(html, /<div class="presence-local-pop" id="presence-local-pop" popover role="dialog"/u);

  const column = columnCards(html);
  const hidden = [...column.matchAll(/<article class="presence-card is-overflow(?: is-near)?"[^>]*>\s*<details[^>]*data-presence-person="([^"]+)"/gu)].map(match => match[1]);
  assert.deepEqual(new Set(hidden), new Set(people.filter(name => name !== state.encounter)), '대화 중인 인물만 칸에 남는다');
  assert.equal(names(column).length, 4, '좁은 화면에서는 칸 카드가 그대로 쓰이므로 모두 그린다');

  const popup = names(popupPart(html));
  assert.equal(popup.length, 4);
  assert.equal(popup[0], state.encounter, '팝업 첫 줄은 대화 중인 인물');
  assert.deepEqual(new Set(popup), new Set(people));
  assert.match(popupPart(html), /id="presence-info-pop-0"/u, '팝업 카드는 칸 카드와 다른 id를 쓴다');
  assert.match(popupPart(html), /data-act="party-change"[^>]*data-command="join"|data-command="join"[^>]*data-act="party-change"/u, '팝업 카드에서도 파티 맺기를 할 수 있다');
});

test('리뉴얼: 현장 인물이 한 명이면 모두 보기는 없지만, 얼굴 한 줄에서 열 팝업은 있다', () => {
  const {state, names: people} = gameWith(1);
  const html = render(state, 'd3');
  assert.match(html, /presence-local-head/u);
  assert.doesNotMatch(html, /presence-local-more|presence-strip-more|is-overflow/u);
  // 오른쪽 칸(1안)은 카드를 얼굴 한 줄로 접으므로, 한 명뿐이어도 팝업에서 파티 맺기를 한다.
  assert.match(html, new RegExp('<div class="presence-strip d3-only" role="group" aria-label="곁에 있는 이들 1명"><span class="presence-strip-count">곁에 <b>1</b></span><button type="button" class="presence-chip" popovertarget="presence-local-pop" aria-haspopup="dialog" aria-label="' + people[0] + ' · 곁에 있는 이들 보기">', 'u'));
  assert.deepEqual(names(popupPart(html)), people);
});

test('리뉴얼: 얼굴 한 줄에는 둘까지, 나머지는 「외 N명」. 넉넉한 화면에서 펼 둘째 · 셋째 카드에만 is-near가 붙는다', () => {
  const {state, names: people} = gameWith(5);
  const html = render(state, 'd3');
  const strip = html.slice(html.indexOf('<div class="presence-strip'), html.indexOf('<div class="presence-local-head">'));
  const faces = [...strip.matchAll(/class="presence-chip-name">([^<]+)</gu)].map(match => match[1]);
  assert.deepEqual(faces, [state.encounter, people.find(name => name !== state.encounter)], '첫 얼굴은 대화 중인 인물');
  assert.match(strip, /class="presence-strip-more" popovertarget="presence-local-pop" aria-haspopup="dialog" aria-label="곁에 있는 이들 5명 모두 보기">외 <b>3<\/b>명/u);
  const column = columnCards(html);
  assert.equal([...column.matchAll(/<article class="presence-card is-overflow is-near"/gu)].length, 2);
  assert.equal([...column.matchAll(/<article class="presence-card is-overflow"/gu)].length, 2);
  // 예전 화면에는 얼굴 한 줄을 만들지 않는다.
  assert.doesNotMatch(render(state, 'classic'), /presence-strip/u);
});

test('예전 화면은 현장 인물을 모두 나열하고 팝업을 만들지 않는다', () => {
  const {state} = gameWith(4);
  const html = render(state, 'classic');
  assert.doesNotMatch(html, /presence-local-head|presence-local-pop|is-overflow/u);
  assert.equal(names(html).length, 4);
});
