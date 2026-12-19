import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {setImmediate as flushed} from 'node:timers/promises';
import {createGame} from '../dist/game/engine.js';
import {GATE_NOTES_28,settleGateNotes} from '../dist/game/gate-notes.js';
import {PORCH_SPECIAL_GUESTS} from '../dist/game/gate-notes-data.js';
import {mailState,buildFallbackLetter} from '../dist/game/mail.js';
import {RANDOM_MAIL_TEMPLATES} from '../dist/game/random-mail-data.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {archiveAnnexDiary,saveAnnexDiaryReply} from '../dist/game/annex.js';
import {residenceDiaryView} from '../dist/ui/residence-diary.js';
import {handwritingFor,handwritingAttr,initHandwriting} from '../dist/ui/handwriting-map.js';

test('정본 쪽지 28인과 특별 손님 4인의 필체가 받은 편지에도 이어진다', () => {
  const state=createGame({name:'서연'});
  const mail=mailState(state);
  const m={id:'letter',kind:'reply',fromKind:'fixed',from:'사현서',fromPlace:'종문성',sentAt:0,arriveAt:0,openedAt:0,must:[]};
  mail.inbox=[m];
  mail.bodies[m.id]=buildFallbackLetter(state,m);
  const render=()=>bookPageFour(state,{mailUI:{selectedId:m.id}});
  const names=[...GATE_NOTES_28.map(e=>e.person), ...PORCH_SPECIAL_GUESTS.map(e=>e.name)];
  assert.equal(new Set(names).size,32);
  const counts={};
  for (const from of names) {
    m.from=from;
    m.fromKind=PORCH_SPECIAL_GUESTS.some(e=>e.name===from) ? 'special' : 'fixed';
    const id=handwritingFor(from);
    assert.ok(id,from);
    counts[id]=(counts[id] || 0)+1;
    assert.ok(render().includes(`class="cb-letter-body" data-hand="${id}"`),from);
  }
  assert.deepEqual(counts,{crisp:6,letter:6,pencil:5,round:5,swift:5,bold:5});
  assert.deepEqual(['사현서','연혜성','사현우','남라온','원새벽','차무연'].map(handwritingFor),
    ['crisp','letter','pencil','round','swift','bold']);
  assert.equal(handwritingAttr('미등록'),'');
});

test('요청과 답례, 대문 방문 쪽지는 종이와 관계없이 작성자의 필체를 쓴다', () => {
  const s=createGame({name:'서연'});
  s.place='tower0';
  s.tower.clearedFloors=Array.from({length:23},(_,i)=>i);
  settleGateNotes(s);
  const gate=s.tower.yard.gate;
  for (const entry of GATE_NOTES_28) {
    const from=entry.person;
    const note={id:'test',from,kind:'first',paper:'notebook',cat:entry.category,qty:entry.qty,postedAt:0,postedSlot:0,cold:false};
    gate.board=[note];
    for (const kind of ['first','reply']) {
      note.kind=kind;
      const html=gateView(s,{pick:{kind:'note',id:'test'}});
      assert.ok(html.includes(`class="gate-hand" data-hand="${handwritingFor(from)}"><span class="hand-prose">`),from+' '+kind);
      const card=html.match(/<span class="gate-pin-text"[^>]*>[\s\S]*?<span class="gate-pin-when">[^<]*<\/span>/u)?.[0];
      assert.ok(card?.includes('data-hand="'+handwritingFor(from)+'"><strong class="gate-pin-from">'+from+'</strong>'),from+' '+kind);
      assert.equal((html.match(/data-hand=/g)||[]).length,2);
    }
  }
  gate.steps['차무연']={step:3};
  assert.match(gateView(s,{pick:{kind:'guest',id:'차무연'}}),/aria-label="평상 손님"[\s\S]*class="gate-hand" data-hand="bold"/);
});

test('기관·공지·주민·잡우편·미등록 인물과 보낸 편지의 서체는 바뀌지 않는다', () => {
  const s=createGame({name:'서연'});
  const mail=mailState(s);
  const m={id:'in',from:'남라온',fromKind:'fixed',kind:'greeting',fromPlace:'종문성',sentAt:0,arriveAt:0,openedAt:0,must:[]};
  mail.inbox=[m];
  mail.bodies[m.id]=buildFallbackLetter(s,m);
  for (const [kind,fromKind,from] of [['notice','fixed'],['institution_letter','institution'],['resident','resident'],['random','fixed'],['reply','special','미등록']]) {
    Object.assign(m,{kind,fromKind,from:from || '남라온',templateId:RANDOM_MAIL_TEMPLATES.find(t=>t.look==='crayon').id});
    const html=bookPageFour(s);
    assert.match(html,/class="cb-letter-body/);
    if (kind==='random') assert.match(html,/is-look-crayon/);
    assert.doesNotMatch(html,/data-hand=/);
  }
  mail.outbox=[{id:'sent',to:'남라온',toKind:'fixed',text:'나의 답장',fromPlace:'bellgate',status:'delivered',sentAt:0,arriveAt:0}];
  const sent=bookPageFour(s,{mailUI:{box:'outbox',selectedId:'sent'}});
  assert.match(sent,/나의 답장/);
  assert.doesNotMatch(sent,/data-hand=/);
});

test('교환일기는 오늘·지난 글 모두 파트너 본문만 손글씨를 지정하고 내 초안과 답장을 구별한다', () => {
  for (const mate of ['사현서','연혜성','편도아','남라온','원새벽','차무연']) {
    const s=createGame({name:'서연',homeCity:'bellgate'});
    s.place='tower0';
    s.tower.clearedFloors=Array.from({length:23},(_,i)=>i);
    s.tower.yard.home={mate,solo:false};
    s.clock.elapsedMinutes=60; // 첫 일기가 도착하는 오전 9시.
    const first=archiveAnnexDiary(s).entry;
    assert.equal(first.partner,mate);
    const verify=html=>{
      assert.match(html,new RegExp(`<p class="hand letter-body"[^>]*data-hand="${handwritingFor(mate)}"><span class="hand-prose">`));
      assert.equal((html.match(/data-hand=/g)||[]).length,1);
    };
    const edit=residenceDiaryView(s);
    verify(edit);
    assert.match(edit,/<textarea [^>]*class="ds-textarea diary-reply"/);
    saveAnnexDiaryReply(s,'내 글은 그대로',first);
    const saved=residenceDiaryView(s);
    verify(saved);
    assert.match(saved,/<p class="hand mine" tabindex="0">내 글은 그대로<\/p>/);
    s.clock.elapsedMinutes+=1440;
    const history=residenceDiaryView(s,{entryDay:first.day,entryPartner:mate});
    verify(history);
    assert.match(history,/오늘로 돌아가기/);
  }
});

test('대표 인물의 손글씨는 미리 읽는 이름과 CSS·웹폰트 원본이 일치한다', async () => {
  const css=readFileSync(new URL('../dist/ui/handwriting-fonts.css',import.meta.url),'utf8');
  const requested=new Set();
  const doc={
    documentElement:{hasAttribute:()=>false,childElementCount:0},
    fonts:{load:spec=>{requested.add(spec);return [{status:'loaded'}];},check:()=>true},
    defaultView:{requestIdleCallback:fn=>fn(),MutationObserver:class {observe(){}}},
  };
  initHandwriting(doc);
  await flushed();
  for (const [name,face,file] of [
    ['사현서','Nanum EongGeongKwiCe','Unggungqui.woff'],
    ['사현우','Griun Dolce','Griun_Dolce-Rg.woff2'],
    ['차무연','Griun PolHumanrights','Griun_PolHumanrights-Rg.woff2'],
    ['남라온','Griun Gellyroll','Griun_Gellyroll-Rg.woff2'],
  ]) {
    const group=css.split('[data-hand="'+handwritingFor(name)+'"]')[1]?.split('}')[0];
    assert.ok(group?.includes('--hand-font:"'+face+'"'),name);
    const rule=css.split('font-family:"'+face+'"')[1]?.split('}')[0];
    assert.ok(rule?.includes('/'+file+'"'),name);
    assert.ok(requested.has('400 20px "'+face+'"'),name);
  }
});

test('늦은 응답과 수첩의 부분 갱신이 이미 노출된 글꼴을 바꾸거나 숨기지 않는다', async () => {
  let observe,timeout,resolve;
  const delayed=new Promise(done=>{resolve=done;});
  const el={dataset:{hand:'crisp'},nodeType:1,hasAttribute:()=>true};
  const doc={
    documentElement:el,
    fonts:{
      load:spec=>spec.includes('Nanum EongGeongKwiCe') ? delayed : spec.includes('Griun Dolce') ? [] : [{status:'loaded'}],
      check:()=>true,
    },
    defaultView:{
      setTimeout(fn){timeout=fn;}, clearTimeout(){}, requestIdleCallback(){},
      MutationObserver:class {constructor(fn){observe=fn;} observe(){}},
    },
  };
  initHandwriting(doc);
  await flushed();
  assert.equal(el.dataset.handState,undefined);
  timeout();
  assert.equal(el.dataset.handState,'local');
  resolve([{status:'loaded'}]);
  await flushed();
  assert.equal(el.dataset.handState,'local');
  const patch=()=>observe([{type:'attributes',target:el}]);
  delete el.dataset.handState;
  patch();
  assert.equal(el.dataset.handState,'local');
  const reopened={...el,dataset:{hand:'crisp'}};
  observe([{type:'childList',addedNodes:[reopened]}]);
  await flushed();
  assert.equal(reopened.dataset.handState,'ready');
  el.dataset.hand='pencil';
  patch();
  await flushed();
  assert.equal(el.dataset.handState,'local','미등록 face는 check가 참이어도 성공으로 보지 않는다');
  el.dataset.hand='bold';
  patch();
  await flushed();
  assert.equal(el.dataset.handState,'ready');
  delete el.dataset.handState;
  patch();
  assert.equal(el.dataset.handState,'ready');
  delete el.dataset.hand;
  patch();
  assert.equal(el.dataset.handState,undefined);
});
