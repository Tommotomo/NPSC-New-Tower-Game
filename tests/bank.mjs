import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {performFieldAction,fieldView} from '../dist/game/field-kit.js';
import {bankView,bankQuote} from '../dist/game/bank.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {localOocAnswer} from '../dist/game/ooc.js';
import {fieldKitPanel,fieldCommand} from '../dist/ui/field-kit.js';
import {d3Left} from '../dist/ui/views.js';
import {advanceWorldClock,correctWorldClock} from '../dist/game/world-clock.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';

const game = (level=1) => createGame({name:'보리',sheet:{level:String(level)}});
const trade = (s,id,quantity,expectedRevision=s.field.revision) => performFieldAction(s,{type:'bank',id,quantity,expectedRevision});
const reload = s => importGameBackup(exportGameBackup(s));
const balances = s => {
  const {cash,savings,principal,interest} = bankView(s);
  return [cash,savings,principal,interest];
};

test('기존 기록은 빈 계좌로 열리고 입출금은 보유금에 즉시 반영된다', () => {
  const old = game();
  delete old.field.bank;
  const s = reload(old);
  const {turn,clock} = structuredClone(s);
  const cash = s.field.coins;
  assert.deepEqual(balances(s),[cash,0,0,0]);
  assert.match(fieldKitPanel(s,'bank'),/보리 · 등반자 계좌/);
  assert.equal(s.field.bank,undefined);
  trade(s,'deposit',cash);
  assert.equal(fieldView(s).coins,0);
  assert.deepEqual(balances(s),[0,cash,0,0]);
  const next = reload(s);
  trade(next,'withdraw',3);
  assert.deepEqual(balances(next),[3,cash-3,0,0]);
  trade(next,'withdraw',cash-3);
  assert.deepEqual(balances(next),[cash,0,0,0]);
  assert.deepEqual(next.clock,clock);
  assert.equal(next.turn,turn);
  validateRecord(next);
});

test('대출할 때만 5%를 올림하고 기존 대출을 포함한 납부액을 표시한다', () => {
  const s = game();
  const cash = s.field.coins;
  for (const [amount,fee] of [[1,1],[19,1],[20,1],[21,2],[61,4],[100,5]]) {
    assert.equal(bankQuote(bankView(s),'borrow',amount).fee,fee);
  }
  trade(s,'borrow',61);
  trade(s,'borrow',39);
  assert.deepEqual(balances(s),[cash+100,0,100,6]);
  assert.equal(bankView(s).max.borrow,0);
  s.clock.elapsedMinutes += 1440*365;
  const next = reload(s);
  assert.deepEqual(balances(next),[cash+100,0,100,6]);
  assert.match(localOocAnswer(next,'은행 예금과 대출은 얼마야?'),/종루은행.*갚을 금액 은화 1닢 · 동화 6닢/);
  trade(next,'repay',3);
  assert.deepEqual(balances(next),[cash+97,0,100,3]);
  assert.equal(bankView(next).max.borrow,0);
  trade(next,'repay',7);
  assert.deepEqual(balances(next),[cash+90,0,96,0]);
  assert.equal(bankView(next).max.borrow,4);
  assert.match(trade(next,'repay',96),/상환 완료/);
  assert.deepEqual(balances(reload(next)),[cash-6,0,0,0]);
});

test('레벨당 은화 한 닢까지 빌리고 보유금보다 많은 돈을 상환하지 않는다', () => {
  const s = game(3);
  assert.equal(bankView(s).limit,300);
  trade(s,'borrow',300);
  assert.throws(()=>trade(s,'borrow',1),/대출 한도/);
  trade(s,'deposit',s.field.coins);
  assert.throws(()=>trade(s,'repay',1),/보유금/);
  trade(s,'withdraw',27);
  trade(s,'repay',27);
  assert.deepEqual(balances(s).slice(2),[288,0]);
  assert.equal(bankView(s).max.borrow,12);
});

test('잘못된 금액, 오래된 창, 진행 중인 장면과 한도 초과 거래는 계좌와 로그를 바꾸지 않는다', () => {
  const s = game();
  const rev = s.field.revision;
  trade(s,'deposit',3);
  const before = structuredClone(s);
  for (const q of [0,-1,0.01,'3',null,undefined,NaN,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    assert.throws(()=>trade(s,'borrow',q));
  }
  assert.throws(()=>trade(s,'constructor',2));
  assert.throws(()=>trade(s,'deposit',1,rev),/현장/);
  assert.throws(()=>trade(s,'withdraw',4),/예금/);
  assert.throws(()=>trade(s,'deposit',s.field.coins+1),/보유금/);
  assert.throws(()=>trade(s,'repay',1),/상환액/);
  assert.throws(()=>trade(s,'borrow',101),/한도/);
  s.pendingReply = {};
  assert.throws(()=>trade(s,'borrow',10),/장면/);
  s.pendingReply = before.pendingReply;
  if (!Object.hasOwn(before,'pendingReply')) delete s.pendingReply;
  assert.deepEqual(s,before);
  s.field.coins=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>trade(s,'borrow',1),/저장/);
  assert.throws(()=>trade(s,'withdraw',1),/저장/);
  s.field.bank.savings=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>trade(s,'deposit',1),/저장/);
});

test('저장 형식이 깨진 예금이나 빚은 초기화하지 않고 거절한다', () => {
  const s=game();
  trade(s,'deposit',2);
  for (const change of [{savings:-1},{interest:1},{principal:1.5},{savings:'3'},{interest:Infinity}]) {
    const bad=structuredClone(s);
    Object.assign(bad.field.bank,change);
    assert.throws(()=>validateRecord(bad));
  }
  validateRecord(s);
});

test('보급 갈피와 보급 창의 상점 다음은 은행이며 장부에 최근 5건을 표시한다', () => {
  const s=game();
  const previous=globalThis.document;
  try {
    globalThis.document = {documentElement:{dataset:{visualTheme:'d3'}}};
    assert.match(d3Left(s),/data-field-tab="shop"[\s\S]*?data-field-tab="bank"[\s\S]*?data-field-tab="craft"/);
    assert.match(fieldKitPanel(s,'bank'),/data-id="shop"[\s\S]*?data-id="bank"[\s\S]*?data-id="craft"/);
  } finally {
    if (previous) globalThis.document=previous;
    else delete globalThis.document;
  }
  const cmd = fieldCommand({command:'bank',id:'deposit',quantity:'1',revision:String(s.field.revision)});
  performFieldAction(s,cmd);
  for (let i=0; i<5; i++) trade(s,i%2===0?'withdraw':'deposit',1);
  const html=fieldKitPanel(reload(s),'bank');
  assert.match(html,/data-bank-mode="borrow"/);
  assert.match(html,/data-bank-mode="repay"/);
  assert.equal((html.match(/일차<\/td>/g) || []).length,5);
  assert.match(html,/aria-label="최근 은행 거래"/);
});

const days = (s,n) => advanceWorldClock(s, 1440*n);

test('은행을 열지 않아도 매주 20%가 복리로 입금되고 최근 이자와 다음 예상액이 표시된다', () => {
  const s = game();
  s.field.coins=100;
  trade(s,'deposit',100);
  days(s,6);
  assert.equal(s.field.bank.savings,100);
  assert.equal(bankView(s).depositInterest.left,1);
  days(s,1);
  assert.equal(s.field.bank.savings,120);
  assert.equal(bankView(s).depositInterest.expected,24);
  days(s,7);
  assert.equal(s.field.bank.savings,144);
  assert.equal(s.field.coins,0);
  const n=reload(reload(s));
  assert.deepEqual(n.field.bank,s.field.bank);
  const html=fieldKitPanel(n,'bank');
  assert.match(html,/7일마다 20% 복리/);
  assert.match(html,/최근 지급 · 15일차 \+24동/);
  assert.match(html,/7일 뒤 \+28동 예상/);
  assert.match(localOocAnswer(n,'예금 이자 알려줘'),/20% 복리/);
  trade(n,'withdraw',144);
  assert.equal(n.field.coins,144);
  assert.equal(n.field.bank.savings,0);
});

test('도중에 입출금해도 지난 날짜에 소급하지 않고 소액 이자는 다음 정산으로 이월한다', () => {
  const s=game();
  s.field.coins=350;
  trade(s,'deposit',35);
  days(s,6);
  trade(s,'deposit',315);
  assert.equal(bankView(s).depositInterest.expected,16);
  days(s,1);
  assert.equal(s.field.bank.savings,366);
  trade(s,'withdraw',296);
  days(s,2);
  trade(s,'withdraw',70);
  days(s,5);
  assert.equal(s.field.bank.savings,4);
  const tiny=game();
  trade(tiny,'deposit',1);
  days(tiny,28);
  assert.equal(tiny.field.bank.savings,1);
  const n=reload(tiny);
  days(n,7);
  assert.equal(n.field.bank.savings,2);
});

test('대출 원금은 이자 대상에서 빠지고 대출 이자는 시간이 지나도 늘지 않는다', () => {
  const s=game();
  s.field.coins=100;
  trade(s,'borrow',100);
  trade(s,'deposit',100);
  days(s,21);
  assert.deepEqual(balances(s),[100,100,100,5]);
  trade(s,'deposit',100);
  days(s,7);
  assert.deepEqual(balances(s),[0,220,100,5]);
  days(s,7);
  assert.deepEqual(balances(s),[0,244,100,5]);
  trade(s,'withdraw',105);
  trade(s,'repay',105);
  assert.equal(bankView(s).depositInterest.net,139);
});

test('이전 계좌는 로드한 날부터 시작하고 설정에서 날짜만 바꿔서는 이자가 중복되지 않는다', () => {
  const old=game();
  days(old,50);
  old.field.bank={savings:100,principal:0,interest:0};
  const s=reload(old);
  assert.equal(s.field.bank.savings,100);
  days(s,3);
  correctWorldClock(s,{date:'2040-05-01',time:'08:00'});
  const n=reload(s);
  assert.equal(bankView(n).depositInterest.left,4);
  assert.equal(n.field.bank.savings,100);
  days(n,4);
  assert.equal(reload(n).field.bank.savings,120);
});

test('대기 중인 장면의 이자는 확정할 때 한 번만 원본 계좌에 더한다', () => {
  const s=game();
  s.field.coins=100;
  trade(s,'deposit',100);
  days(s,6);
  advanceScene(s,{kind:'act',text:'/대기 24시간',expectedTurn:s.turn},true);
  assert.equal(s.field.bank.savings,100);
  assert.equal(s.pendingReply.scene.field.bank.savings,120);
  const n=reload(s);
  finishScene(n,n.pendingReply.id);
  assert.equal(n.field.bank.savings,120);
  assert.equal(reload(n).field.bank.savings,120);
});

test('오랜 시간 경과와 하루씩 진행한 이자 정산이 같고 최대 잔액까지 안전하다', () => {
  const one=game();
  one.field.coins=117;
  trade(one,'deposit',117);
  const daily=structuredClone(one);
  days(one,99);
  for(let i=0;i<99;i++) days(daily,1);
  assert.deepEqual(one.field.bank,daily.field.bank);
  days(one,2000);
  assert.equal(one.field.bank.savings,Number.MAX_SAFE_INTEGER);
  validateRecord(one);
  const bad=structuredClone(one);
  bad.field.bank.accrual.days=7;
  assert.throws(()=>validateRecord(bad));
});
