import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {composeMail, syncMailState} from '../dist/game/mail.js';
import {ALL_FIXED_MAIL_NAMES} from '../dist/game/mail-data.js';
import {RANDOM_MAIL_TEMPLATES} from '../dist/game/random-mail-data.js';
import {belovedWaxForSender, bookPageFour, envelopeLook} from '../dist/ui/climber-book-mail.js';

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
  assert.equal(resident.wax, 'neighbor');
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

test('밀랍은 발신지·편지 갈래·관계에 맞추고 공문과 양쪽 특급을 우선한다', () => {
  const look = props => envelopeLook({...base, ...props}).wax;
  const random = (cat, templateId) => look({kind:'random',fromKind:'random',cat,templateId});
  assert.equal(look({fromPlaceId:'havvik'}), 'overseas');
  assert.equal(look({fromPlace:'하브비크 · 우편함'}), 'overseas');
  assert.equal(look({fromKind:'institution',fromPlaceId:'havvik'}), 'official');
  assert.equal(look({from:'카인',express:true,courier:'kuduni',appointment:{status:'confirmed'}}), 'kuduni');
  assert.equal(look({fromKind:'special',from:'모로',express:true}), 'express');
  for (const from of ['모로','오디','도레','티스푼 경']) assert.equal(look({fromKind:'special',from}), 'moro');
  for (const from of ['마고','도톰']) assert.equal(look({fromKind:'special',from}), 'trade');
  assert.equal(look({fromKind:'special',from:'소해'}), 'mail');
  assert.equal(look({fromKind:'resident',topicId:'pet_update'}), 'animal');
  assert.equal(look({topicId:'pet_settle'}), 'animal');
  assert.equal(look({cause:'boss:12'}), 'affection');
  assert.equal(random('mystery','mystery.key-drawing'), 'secret');
  assert.equal(random('mystery','mystery.blank-with-petal'), 'mystery');
  assert.equal(random('invite','invite.sunveil.star-night'), 'promise');
  assert.equal(random('invite','invite.glimmercove.lamp-night'), 'affection');
  assert.equal(random('unknown'), 'mail');
  const seen = new Set();
  for (const t of RANDOM_MAIL_TEMPLATES) {
    const wax = random(t.cat,t.id);
    seen.add(wax);
    if (t.id.startsWith('mystery.bottle.')) assert.equal(wax, 'overseas');
    if (['guild','nation','town'].includes(t.cat)) assert.equal(wax, 'official');
    if (t.coupon) assert.equal(wax, 'trade');
  }
  for (const expected of ['animal','neighbor','affection','overseas','secret','trade','luck','mystery','traveler','promise']) {
    assert.ok(seen.has(expected), expected);
  }
});

test('연인 인장 2종과 로즈 보더 봉투는 연인·약혼자·부부의 편지에 캐릭터별로 배정되고 약속과 입양 소식은 따로 표시한다', () => {
  const split = new Map([['beloved', 0], ['belovedRose', 0]]);
  for (const name of ALL_FIXED_MAIL_NAMES) {
    const w = belovedWaxForSender(name);
    assert.ok(split.has(w), name);
    split.set(w, split.get(w) + 1);
  }
  assert.equal(split.get('beloved'), 14, '고정 인물 절반은 밀크 블러시 반지 인장');
  assert.equal(split.get('belovedRose'), 14, '고정 인물 절반은 크림·로즈 마블 꽃봉오리 인장');

  for (const bond of ['절친','연인','약혼자','부부','헤어진 사이']) {
    const state = createGame({name:'서연'}, {firstMeeting:'남라온',travelTogether:false});
    state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'관계 기록',
      rpChange:{field:'relationship',person:'남라온',value:bond}});
    const letter = {...base,from:'남라온',tone:'친밀',fromPlace:'종문성 · 전언대'};
    const romantic = ['연인','약혼자','부부'].includes(bond);
    const expectedWax = romantic ? belovedWaxForSender('남라온') : 'mail';
    const expectedPaper = romantic ? 'beloved' : 'ivory';
    assert.equal(envelopeLook(letter,state).wax, expectedWax, bond);
    assert.equal(envelopeLook(letter,state).paper, expectedPaper, bond);
    assert.equal(envelopeLook({...letter,appointment:{status:'proposed'}},state).wax, 'promise');
    assert.equal(envelopeLook({...letter,topicId:'pet_growth'},state).wax, 'animal');
    assert.equal(envelopeLook({...letter,express:true},state).wax, 'express');
  }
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

test('신규 봉투 12종 포함 전체 16종 지질이 편지 성격에 따라 빠짐없이 매핑된다', () => {
  const paperOf = props => envelopeLook({...base, ...props}).paper;
  const randomPaper = (cat, extra = {}) => paperOf({kind:'random', fromKind:'random', cat, ...extra});
  assert.equal(paperOf({fromPlaceId:'havvik'}), 'ocean');
  assert.equal(randomPaper('mystery', {templateId:'mystery.bottle.tide'}), 'ocean');
  assert.equal(randomPaper('nation'), 'nation');
  assert.equal(randomPaper('flyer'), 'flyer');
  assert.equal(randomPaper('misdelivered'), 'stray');
  assert.equal(randomPaper('prank'), 'stray');
  assert.equal(paperOf({fromKind:'special', from:'모로'}), 'upper');
  assert.equal(paperOf({topicId:'pet_update'}), 'animal');
  assert.equal(randomPaper('animal'), 'animal');
  assert.equal(randomPaper('bill'), 'trade');
  assert.equal(paperOf({fromKind:'special', from:'마고'}), 'trade');
  assert.equal(randomPaper('postcard'), 'postcard');
  assert.equal(randomPaper('guild'), 'guild');
  assert.equal(randomPaper('invite'), 'festival');
  assert.equal(paperOf({appointment:{status:'proposed'}}), 'festival');
  assert.equal(randomPaper('mystery', {templateId:'mystery.key-drawing'}), 'lost');
});

test('봉투 2안: 밀랍 그림 17종과 신규 봉투 문양 에셋이 자료에 있고 화면 규칙이 그것을 쓴다', () => {
  const css = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  for (const name of ['wax-mail', 'wax-express', 'wax-kuduni', 'wax-official',
    'wax-overseas', 'wax-animal', 'wax-affection', 'wax-mystery', 'wax-moro', 'wax-trade',
    'wax-beloved', 'wax-beloved-rose', 'wax-traveler', 'wax-neighbor', 'wax-promise', 'wax-luck', 'wax-secret']) {
    assert.ok(existsSync(new URL(`../dist/assets/mail/${name}.webp`, import.meta.url)), name);
    assert.match(css, new RegExp(`url\\(\\.\\./assets/mail/${name}\\.webp\\)`, 'u'));
  }
  for (const asset of [
    'canaan-tracery.svg', 'beloved-wreath.svg', 'beloved-band-vine.svg',
    'ocean-compass.svg', 'nation-tracery.svg', 'nation-brocade.svg', 'nation-fret-top.svg', 'nation-fret-bottom.svg',
    'upper-stars.svg', 'animal-tracery.svg', 'animal-band.svg', 'trade-tracery.svg', 'trade-band.svg',
    'postcard-sky.webp', 'guild-tracery.svg', 'festival-tracery.svg', 'festival-band.svg', 'lost-tracery.svg', 'lost-return.svg',
  ]) {
    assert.ok(existsSync(new URL(`../dist/assets/mail/${asset}`, import.meta.url)), asset);
    assert.match(css, new RegExp(asset.replace('.', '\\.'), 'u'));
  }
  assert.doesNotMatch(css, /\.cb-wax-seal|\.cb-postmark-ring|\.cb-env-flap/u, '예전 봉투 규칙은 지웠다');
});
