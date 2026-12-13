import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {ANNEX_STAMP_PLACES} from '../dist/game/annex-data.js';
import {buildFallbackLetter, mailHasDue, mailState, openMailEntry} from '../dist/game/mail.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';

function inbox(overrides={}) {
  const state=createGame({name:'등반자'});
  const entry={id:'test-mail',from:'남라온',fromKind:'fixed',kind:'greeting',fromPlace:'돛나루 · 전언대',
    sentAt:0,arriveAt:0,openedAt:null,must:[],...overrides};
  mailState(state).inbox.push(entry);
  return {state,entry,render:()=>bookPageFour(state,{mailUI:{selectedId:entry.id}})};
}

test('발신지를 기록한 봉투는 열람 위치와 무관하게 해당 지역의 완성 우표와 별도 소인을 쓴다',()=>{
  const {state,entry,render}=inbox();
  for (const id of ANNEX_STAMP_PLACES) {
    entry.fromPlace=placeById[id].name+' · 우편 거점';
    const html=render();
    assert.ok(html.includes('./assets/diary/stamps/'+id+'.png'),entry.fromPlace);
    assert.ok(html.includes('class="cb-env-postmark"'));
    assert.ok(!html.includes('cb-env-stamp-foot') && !html.includes('cb-letter-ornament'));
  }
  entry.fromPlace='0층 문턱도시 구난소';
  assert.ok(render().includes('/stamps/tower0.png'));
  entry.fromPlace='sailport';
  assert.ok(render().includes('/stamps/sailport.png'));
  assert.equal(entry.openedAt,null);
  assert.equal(mailHasDue(state),true);
});

test('미지원 발신지의 우표는 인물 초상·기관 문장·일반 글자를 그대로 표시한다',()=>{
  const {entry,render}=inbox({fromPlace:'마을 밖 · 종문성으로 가는 길'});
  const card=()=>render().match(/<article class="cb-env-card"[\s\S]*?<\/article>/u)?.[0] || '';
  assert.match(card(),/class="cb-env-stamp-face"><svg[\s\S]*?<img class="dossier-portrait-img"/u);
  assert.doesNotMatch(card(),/cb-env-town-stamp/u);
  entry.fromKind='institution';entry.kind='notice';
  assert.match(card(),/cb-env-stamp-mark/u);
  entry.fromKind='resident';entry.kind='resident';
  assert.match(card(),/cb-env-stamp-glyph/u);
});

test('개봉한 편지는 발신인의 필체만 쓰고 장식 없이 원문·답장·다시 쓰기를 유지한다',()=>{
  const {state,entry,render}=inbox();
  const body=buildFallbackLetter(state,entry);
  body.paragraphs=['첫 문단\n둘째 줄','<장식> & 문장'];
  openMailEntry(state,entry.id,body);
  const prior=structuredClone(state);
  const html=render();
  assert.match(html,/class="cb-letter-body" data-hand="round"/u);
  assert.doesNotMatch(html,/cb-letter-ornament|diary\/ornaments\//u);
  assert.ok(html.includes('첫 문단<br>둘째 줄') && html.includes('&lt;장식&gt; &amp; 문장'));
  assert.ok(html.includes('data-act="mail-rewrite"') && html.includes('data-reply-to="test-mail"'));
  assert.equal(mailHasDue(state),false);
  assert.deepEqual(state,prior);
  entry.from='도톰';entry.fromKind='special';
  const special=render();
  assert.match(special,/class="cb-letter-body" data-hand="round"/u);
  assert.doesNotMatch(special,/cb-letter-ornament|diary\/ornaments\//u);
  entry.from='미등록';
  assert.ok(!render().includes('cb-letter-ornament'));
  entry.from='남라온';entry.fromKind='resident';entry.kind='resident';
  assert.ok(!render().includes('cb-letter-ornament'));
});
