import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {buildFallbackLetter, composeMail, mailState, openMailEntry, playerLetterForReply, syncMailState} from '../dist/game/mail.js';
import {buildMailRequest, LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {MAIL_STATIONERY} from '../dist/game/mail-stationery-data.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {seedTrust} from './support/mail-trust.mjs';

const daily = '아침부터 바람이 시원해서 창을 열어 두고 안부를 적어요.';
const ask = '이 편지지가 어느 마을 풍경인지 알겠어요? 무슨 그림이 보이는지 궁금해요.';
function send({stationery = 'belgora', text = daily, trust = 65, to = '남라온'} = {}) {
  const state = createGame({name:'연우'}, {firstMeeting:'남라온', travelTogether:false});
  state.id = '00000000-0000-4000-8000-000000000012';
  const special = to === '울바';
  if (special) {
    state.tower.exploredFloors.push(12);
    state.log.push({id:crypto.randomUUID(), role:'system', place:'tower12', turn:state.turn,
      text:'울바를 만났다.', npcEncounter:{id:'NPC02', name:to, floor:12}});
  } else seedTrust(state, to, trust);
  const sent = composeMail(state, {to, toKind:special ? 'special' : 'fixed', text, stationery}).entry;
  state.clock.elapsedMinutes = sent.arriveAt;
  syncMailState(state);
  const mail = mailState(state);
  const reply = mail.inbox.find(m => m.replyToOutboxId === sent.id);
  assert.ok(reply);
  state.clock.elapsedMinutes = reply.arriveAt;
  syncMailState(state);
  return {state, mail, reply, sent};
}

test('본대륙과 해외 43종 모두 보낸 편지의 마을과 그림만 답장에 전한다', () => {
  const {state, mail, reply, sent} = send();
  state.log.push({id:crypto.randomUUID(), role:'system', cityEvent:'canaan-invitation'});
  reply.stationery = 'plain';
  const details = new Set();
  for (const [id, sheet] of Object.entries(MAIL_STATIONERY)) {
    sent.stationery = id;
    const {system, prompt} = buildMailRequest(state, reply.id);
    const {playerStationery:paper, playerLetter, must} = JSON.parse(prompt);
    assert.equal(playerLetter, daily);
    assert.equal(paper.town, placeById[id].name);
    assert.equal(paper.motif, sheet.motif);
    assert.ok(paper.detail.length > 5);
    assert.equal(Boolean(paper.hometown), id === 'cloudanchor');
    assert.ok(['quiet', 'optional'].includes(paper.reaction));
    assert.deepEqual(must, reply.must);
    assert.doesNotMatch(prompt, /stationeryFee|거점 삯|\.webp|#[0-9a-f]{6}/u);
    assert.match(system, /방문 경험/);
    assert.ok(prompt.length <= 5000);
    details.add(paper.detail);
  }
  assert.equal(details.size, 43);
  assert.equal(mail.outbox.length, 1);
});

test('일반·구버전·변조된 종이, 답장이 아닌 편지와 다른 수신인의 원문은 제외한다', () => {
  const {state, reply, sent} = send({stationery:'plain'});
  reply.stationery = 'belgora';
  const request = () => buildMailRequest(state,reply.id);
  for (const id of ['plain', undefined, 'constructor', ['belgora'], '몰래 끼워 넣은 문장']) {
    sent.stationery = id;
    const req = request();
    assert.equal(req.context.playerStationery, undefined);
    assert.equal(req.context.playerLetter, daily);
    assert.equal(req.system, LETTER_SYSTEM_PROMPT);
    assert.doesNotMatch(req.prompt, /태엽 인형|몰래 끼워 넣은 문장/u);
  }
  sent.stationery = 'belgora';
  for (const [obj,key,value] of [[sent,'to','사현서'],[sent,'toKind','special'],[sent,'status','draft'],
    [reply,'kind','greeting'],[reply,'fromKind','institution'],[reply,'replyToOutboxId','missing']]) {
    const old = obj[key];
    obj[key] = value;
    const ctx = request().context;
    assert.equal(ctx.playerStationery, undefined);
    assert.equal(ctx.playerLetter, undefined);
    obj[key] = old;
  }
});

test('그림을 물으면 기본 답장과 다시 쓰기에 반영하고, NPC가 고른 종이·비용·동봉 추신을 섞지 않는다', () => {
  const {state, reply, sent} = send({text:ask});
  const coins = state.field.coins;
  reply.stationery = 'snowcrest';
  reply.enclosed = {id:'item.gift.wildflower',reason:'선물 답례'};
  const body = buildFallbackLetter(state, reply);
  assert.match(body.paragraphs.join(' '), /벨고라.*태엽 인형/u);
  assert.doesNotMatch(body.paragraphs.join(' '), /안부를 전한다|“|\.\./u);
  assert.ok(body.postscript);
  assert.doesNotMatch(body.paragraphs.join(' '), /설산|1닢|신뢰/u);
  const req = buildMailRequest(state, reply.id);
  assert.equal(req.context.playerStationery.reaction, 'asked');
  assert.match(req.system, /직접 물은 내용/u);
  assert.equal(req.context.letter.replyHook, undefined);
  assert.equal(req.context.enclosed, '선물 답례');
  assert.equal(sent.stationery, 'belgora');
  openMailEntry(state,reply.id,body);
  const loaded = importGameBackup(exportGameBackup(state));
  const rewrite = buildMailRequest(loaded,reply.id,{extraGuidance:'한 문단으로 짧게.'});
  assert.deepEqual(rewrite.context.playerStationery, req.context.playerStationery);
  assert.match(rewrite.system, /한 문단으로 짧게/u);
  assert.equal(loaded.field.coins,coins);
});

test('특별 인물도 종이를 알아보고, 초대 전의 색유리 그림에 비밀 지명은 붙이지 않는다', () => {
  const {state, reply} = send({text:ask, to:'울바', stationery:'promisehold'});
  const req = buildMailRequest(state,reply.id);
  assert.equal(req.context.playerStationery.town, undefined);
  assert.equal(req.context.playerStationery.motif, '녹금빛 유리창');
  const answer = buildFallbackLetter(state,reply).paragraphs.join(' ');
  assert.match(answer, /녹금빛 유리창.*그려 놨네/u);
  assert.match(answer, /붉은 벙어리장갑/u);
  assert.doesNotMatch(req.prompt + answer, /promisehold|약속의 땅|성소의 유리창|가나안/u);
});

test('신뢰와 성격, 고향, 본문에 따라 가끔만 반응하며 같은 답장에서는 다시 뽑지 않는다', () => {
  const {state, mail, reply, sent} = send();
  const count = (tone, from = '남라온', text = daily, stationery = 'belgora') => {
    const copy = {...mail, outbox:[{...sent, to:from, text, stationery}]};
    return Array.from({length:500}, (_,i) =>
      playerLetterForReply(state, copy, {...reply, from, tone, id:'sample-'+i}).paper.reaction
    ).filter(r => r === 'optional').length;
  };
  const usual = count('편함');
  assert.ok(0 < count('격식') && count('격식') < usual && usual < count('친밀'));
  assert.ok(count('편함','단우주') < usual);
  assert.ok(usual < count('편함','남라온',daily,'cloudanchor'));
  assert.ok(usual < count('편함','남라온','저녁 노을을 보다가 네 생각이 나서 편지를 썼어. 고마워.'));
  assert.ok(count('친밀','남라온','구름닻이 떠올라 이 편지지를 골랐어요.','cloudanchor') < 250);
  const request = () => buildMailRequest(state,reply.id).context.playerStationery;
  const before = request();
  seedTrust(state,'남라온',0);
  assert.deepEqual(request(),before);
  assert.deepEqual(request(),buildMailRequest(state,reply.id,{extraGuidance:'더 짧게'}).context.playerStationery);
});

test('사과·위급한 소식·개인사와 직전 그림 언급에는 곁말을 덧붙이지 않는다', () => {
  const {state, mail, reply, sent} = send({trust:95});
  const mode = () => playerLetterForReply(state,mail,reply).paper.reaction;
  // 원래라면 그림을 언급할 수 있는 답장으로 검사한다.
  for (let i=0; i<100 && mode()!=='optional'; i++) reply.id = 'optional-'+i;
  assert.equal(mode(),'optional');
  assert.match(buildMailRequest(state,reply.id).system, /어울릴 때만 한마디/u);
  assert.match(buildFallbackLetter(state,reply).paragraphs.join(' '), /태엽 인형/u);
  for (sent.text of ['친구가 많이 다쳤어. 급한 일이야.', '정말 미안해. 어제 일은 내 잘못이야.', '너만의 비밀을 들려줄래?', '편지지 얘기는 하지 마.']) {
    assert.equal(mode(),'quiet',sent.text);
    assert.match(buildMailRequest(state,reply.id).system, /언급하지 않는다/u);
    assert.doesNotMatch(buildFallbackLetter(state,reply).paragraphs.join(' '), /태엽 인형/u);
  }
  sent.text = '편지지는 직접 골랐어. 저녁에 뭘 먹었는지 궁금해.';
  assert.equal(mode(),'optional');
  reply.apologyReply = true;
  assert.equal(mode(),'quiet');
  reply.apologyReply = false;
  mail.inbox.push({...reply,id:'older',sentAt:0,openedAt:1});
  mail.bodies.older = {paragraphs:['네 편지지 그림이 기억나.']};
  assert.equal(mode(),'quiet');
  for (const question of [ask, '내가 보낸 편지에 무슨 그림이 그려져 있는지 보여?', '이번에 고른 편지지 마음에 들어?']) {
    sent.text = question;
    assert.equal(mode(),'asked',question);
  }
});

test('남라온은 우편을 받는 종문성과 고향 구름닻을 구분하고 편지지로 함께 여행했다고 단정하지 않는다', () => {
  const {state, mail, reply, sent} = send({stationery:'cloudanchor', trust:95});
  const paper = () => playerLetterForReply(state, mail, reply).paper;
  for (let i=0; i<100 && paper().reaction!=='optional'; i++) reply.id = 'home-'+i;
  assert.equal(paper().reaction,'optional');
  assert.equal(paper().hometown,true);
  const body = buildFallbackLetter(state,reply).paragraphs.join(' ');
  assert.match(body,/구름닻.*고향/u);
  assert.doesNotMatch(body,/함께|같이|다녀오셨/u);
  sent.stationery = 'bellgate';
  assert.equal(paper().hometown,undefined);
});
