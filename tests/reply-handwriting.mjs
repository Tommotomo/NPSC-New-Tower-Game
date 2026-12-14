import assert from 'node:assert/strict';
import test from 'node:test';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {REPLY_HANDWRITINGS,REPLY_HANDWRITING_KEY,createReplyHandwritingPrefs} from '../dist/ui/reply-handwriting.js';

test('내 손글씨체는 메모앤옥자체로 시작하고 기기에서 고른 필체를 새로 열어도 유지한다',()=>{
  const saved=new Map();
  const storage={getItem:key=>saved.get(key) ?? null,setItem:(key,value)=>saved.set(key,value)};
  const root={dataset:{}};
  const prefs=createReplyHandwritingPrefs({storage,root});
  assert.equal(prefs.get(),'memo');
  assert.equal(root.dataset.replyHand,'memo');
  for(const {id} of REPLY_HANDWRITINGS) {
    assert.equal(prefs.set(id),id);
    assert.equal(root.dataset.replyHand,id);
    assert.equal(saved.get(REPLY_HANDWRITING_KEY),id);
    const reopened={dataset:{}};
    assert.equal(createReplyHandwritingPrefs({storage,root:reopened}).get(),id);
    assert.equal(reopened.dataset.replyHand,id);
  }
});

test('알 수 없는 필체는 기본값으로 되돌리고 저장소가 차단돼도 현재 화면은 변경한다',()=>{
  const root={dataset:{}};
  const corrupt=createReplyHandwritingPrefs({storage:{getItem:()=>'obsolete',setItem(){}},root});
  assert.equal(corrupt.get(),'memo');
  assert.equal(corrupt.set('tture'),'tture');
  for (const oldId of ['local','crisp','letter','pencil','round','swift','bold']) {
    assert.equal(createReplyHandwritingPrefs({storage:{getItem:()=>oldId},root}).get(),'memo');
    assert.equal(root.dataset.replyHand,'memo');
  }
  assert.equal(corrupt.set('__proto__'),'memo');
  assert.equal(root.dataset.replyHand,'memo');
  const blocked=()=>{throw new Error('storage blocked');};
  const prefs=createReplyHandwritingPrefs({storage:{getItem:blocked,setItem:blocked},root});
  assert.equal(prefs.get(),'memo');
  assert.equal(prefs.set('busan'),'busan');
  assert.equal(prefs.get(),'busan');
  assert.equal(root.dataset.replyHand,'busan');
});

test('화면 · 소리 탭에서 지정한 내 손글씨체 3종만 선택하고 미리 볼 수 있다',()=>{
  const html=gameSettingsView({state:null});
  const panel=html.split('data-settings-panel="general"')[1]?.split('role="tabpanel"')[0] ?? '';
  const select=panel.match(/<select\b[^>]*\bdata-reply-handwriting\b[^>]*>([\s\S]*?)<\/select>/u)?.[1];
  assert.ok(select);
  assert.deepEqual([...select.matchAll(/<option\b[^>]*\bvalue="([^"]+)"[^>]*\bselected\b/gu)].map(m=>m[1]),['memo']);
  const ids=[...select.matchAll(/<option\b[^>]*\bvalue="([^"]+)"/gu)].map(match=>match[1]);
  assert.deepEqual(ids,['memo','busan','tture']);
  assert.deepEqual(REPLY_HANDWRITINGS.map(font=>font.label),['온글잎 메모앤옥자체','부산단디손글씨','그리운X국한박 뚜레']);
  for(const {label} of REPLY_HANDWRITINGS) assert.ok(label && select.includes(label),label);
  assert.match(panel,/class="[^"]*\breply-handwriting-sample\b/u);
});
