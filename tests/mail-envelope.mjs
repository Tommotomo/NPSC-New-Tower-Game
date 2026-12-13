import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {composeMail, syncMailState} from '../dist/game/mail.js';
import {bookPageFour, envelopeLook} from '../dist/ui/climber-book-mail.js';

const base = {id:'mail-test-0', kind:'reply', fromKind:'fixed', express:false, enclosed:null};

test('봉투 2안: 편지 성격에 따라 밀랍 · 지질 · 분류 도장이 갈린다', () => {
  assert.deepEqual(
    (({wax, paper, chop, chopTone}) => ({wax, paper, chop, chopTone}))(envelopeLook(base)),
    {wax:'mail', paper:'ivory', chop:'답장 편지', chopTone:'ink'},
  );
  const express = envelopeLook({...base, kind:'greeting', express:true});
  assert.equal(express.wax, 'express');
  assert.equal(express.paper, 'kraft');
  assert.equal(express.chop, '안부 편지');
  assert.equal(express.chopTone, 'express');

  const notice = envelopeLook({...base, kind:'notice', fromKind:'institution'});
  assert.equal(notice.wax, 'official');
  assert.equal(notice.paper, 'formal');
  assert.equal(notice.chop, '기관 통지');
  assert.equal(envelopeLook({...base, kind:'institution_letter', fromKind:'institution'}).chop, '기관 서한');

  const resident = envelopeLook({...base, kind:'resident', fromKind:'resident'});
  assert.equal(resident.wax, 'mail');
  assert.equal(resident.paper, 'kraft');
  assert.equal(envelopeLook({...base, fromKind:'special'}).chop, '탑 안 답장');
  assert.equal(envelopeLook({...base, enclosed:{name:'찻잎'}}).chopTone, 'enclosed');

  for (const from of ['모세', '미리암', '카인']) {
    const letter = {...base, from};
    assert.equal(envelopeLook(letter).paper, 'canaan');
    assert.equal(envelopeLook(letter).wax, 'mail');
    assert.equal(envelopeLook({...letter, express:true}).wax, 'express');
    assert.equal(envelopeLook({...letter, express:true, courier:'kuduni'}).wax, 'kuduni');
  }
  const circular = envelopeLook({...base, kind:'institution_letter', fromKind:'institution', instId:'canaan'});
  assert.equal(circular.paper, 'canaan');
  assert.equal(circular.wax, 'official');

  const number = envelopeLook(base).number;
  assert.match(number, /^\d{2}$/u);
  assert.equal(envelopeLook(base).number, number, '같은 편지는 우표 번호가 같다');
});

test('봉투 2안: 띠지 밀랍 · 발신지 우표 · 물결 소인 · 괘선 주소란을 그린다', () => {
  const state = createGame({name:'서연'}, {firstMeeting:'남라온', travelTogether:false});
  state.field.coins = 500;
  state.partyMembers = [];
  state.companion = null;
  if (!state.scenePeople.includes('남라온')) state.scenePeople.push('남라온');
  const sent = composeMail(state, {to:'남라온', toKind:'fixed', text:'봉투 모양을 확인하기 위한 편지 본문입니다.'}).entry;
  state.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(state);

  const html = bookPageFour(state, {modelReady:true});
  const card = html.match(/<article class="cb-env-card"[\s\S]*?<\/article>/u)?.[0] || '';
  assert.ok(card, '안 뜯은 봉투가 있다');
  assert.match(card, /data-paper="ivory"/u);
  assert.match(card, /class="cb-env-band"/u);
  assert.match(card, /class="cb-env-wax" data-wax="mail" role="img" aria-label="우편 봉인"/u);
  assert.match(card, /class="cb-env-town-stamp" src="\.\/assets\/diary\/stamps\/bellgate\.png" width="88" height="100"/u, '봉투에 기록된 종문성 우표를 쓴다');
  assert.doesNotMatch(card, /cb-env-stamp-(?:face|foot)/u, '테두리와 글자가 있는 원화에 별도 우표 틀을 겹치지 않는다');
  assert.match(card, /<svg class="cb-env-postmark"[\s\S]*?우편 소인[\s\S]*?종문성/u);
  assert.match(card, /<b>보낸 곳<\/b>/u);
  assert.match(card, /class="cb-env-name">남라온</u);
  assert.match(card, /class="cb-env-chop" data-tone="ink">답장 편지</u);
  assert.doesNotMatch(card, /[A-Za-z]{4,}(?![^<]*>)/u, '봉투 표기에 영어 글자가 없다');
  assert.match(html, /data-act="mail-unseal"[^>]*data-mode="model"[^>]*>뜯어 읽기/u);
  assert.match(html, /class="cb-env-dock"/u);
  assert.doesNotMatch(html, /class="cb-env-note"/u, '봉투 하단 설명문을 제거했다');
  const stage = html.match(/<div class="cb-mail-stage">[\s\S]*?<\/div><section class="cb-col cb-mail-side"/u)?.[0] || '';
  assert.doesNotMatch(stage, /data-act="mail-keep"/u, '봉투 하단에 간직(별) 단추를 두지 않는다');
});

test('봉투 하단 1안: 모델 통신 중에는 중복 안내 없이 실시간 계기판과 중단 단추를 표시한다', () => {
  const state = createGame({name:'서연'}, {firstMeeting:'남라온', travelTogether:false});
  state.field.coins = 500;
  state.partyMembers = [];
  state.companion = null;
  if (!state.scenePeople.includes('남라온')) state.scenePeople.push('남라온');
  const sent = composeMail(state, {to:'남라온', toKind:'fixed', text:'실시간 통신 계기판을 확인하기 위한 편지입니다.'}).entry;
  state.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(state);
  const mailId = state.field.mail.inbox[0].id;

  const busyHtml = bookPageFour(state, {
    modelReady: true,
    mailUI: {
      box: 'inbox',
      mode: 'read',
      selectedId: mailId,
      busyMailId: mailId,
      busyStage: 'streaming',
      busyStartedAt: Date.now() - 3400,
      busyTokens: 184,
      busyCanCancel: true,
    },
  });
  assert.match(busyHtml, /class="cb-env-stage is-busy"/u);
  assert.match(busyHtml, /class="cb-env-telemetry"/u);
  assert.match(busyHtml, /편지 본문 수신 중/u);
  assert.match(busyHtml, /184 tok/u);
  assert.match(busyHtml, /data-mail-timer/u);
  assert.match(busyHtml, /data-act="mail-cancel"/u);
  assert.doesNotMatch(busyHtml, /다른 편지를 여는 동안/u, '현재 여는 편지에 중복 안내가 뜨지 않는다');
  assert.doesNotMatch(busyHtml, /class="cb-env-dock"/u, '통신 중에는 하단 버튼 도크가 계기판으로 제자리 전환된다');

  const otherBusyHtml = bookPageFour(state, {
    modelReady: true,
    mailUI: {
      box: 'inbox',
      mode: 'read',
      selectedId: mailId,
      busyMailId: 'mail-other-id',
      busyStage: 'requesting',
      busyStartedAt: Date.now() - 2100,
    },
  });
  assert.doesNotMatch(otherBusyHtml, /class="cb-env-stage is-busy"/u);
  assert.match(otherBusyHtml, /다른 편지를 여는 중…/u);
  assert.match(otherBusyHtml, /data-mail-timer/u);

  const outboxHtml = bookPageFour(state, {mailUI: {box: 'outbox', mode: 'read', selectedId: sent.id}});
  assert.match(outboxHtml, /보낸 편지 원문은 일지에도 남는다/u);
});

test('봉투 2안: 밀랍 그림 네 장이 자료에 있고 화면 규칙이 그것을 쓴다', () => {
  const css = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  for (const name of ['wax-mail', 'wax-express', 'wax-kuduni', 'wax-official']) {
    assert.ok(existsSync(new URL(`../dist/assets/mail/${name}.webp`, import.meta.url)), name);
    assert.match(css, new RegExp(`url\\(\\.\\./assets/mail/${name}\\.webp\\)`, 'u'));
  }
  assert.ok(existsSync(new URL('../dist/assets/mail/canaan-tracery.svg', import.meta.url)));
  assert.match(css, /canaan-tracery\.svg/u);
  assert.doesNotMatch(css, /\.cb-wax-seal|\.cb-postmark-ring|\.cb-env-flap/u, '예전 봉투 규칙은 지웠다');
});
