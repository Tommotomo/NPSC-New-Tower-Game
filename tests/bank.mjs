import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {performFieldAction,fieldView} from '../dist/game/field-kit.js';
import {bankView,bankQuote} from '../dist/game/bank.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {localOocAnswer} from '../dist/game/ooc.js';
import {fieldKitPanel,fieldCommand} from '../dist/ui/field-kit.js';
import {d3Left} from '../dist/ui/views.js';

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
