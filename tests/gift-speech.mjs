import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateGiftReaction, tasteProfileFor} from '../dist/game/gift-system.js';
import {GATE_NOTE_BY_PERSON, PORCH_GUEST_PROFILES, gateNoteBody} from '../dist/game/gate-notes-data.js';
import {COMPANION_PATRONAGE_DATA} from '../dist/game/companion-patronage-data.js';

const requests = {
  단우주:'보리차 한 잔', 천태율:'맑은 국 한 그릇', 모세:'네 자리도 비워 둘게',
  주연호:'숙성 치즈 한 덩이', 채이레:'방수 기름 한 병', 원새벽:'네 주머니에',
  차무연:'누가 뜨냐고', 사현우:'고양이들 줄 간식', 해원결:'이름꽃 한 송이',
  권파도:'뚝배기 두 그릇', 사현서:'도시락 두 개',
};
const polite = new Set(['주연호','사현우','해원결']);

test('평상 첫 부탁부터 후원 답례까지 등반자를 대하는 말씨를 유지한다', () => {
  for (const [name,phrase] of Object.entries(requests)) {
    const note = GATE_NOTE_BY_PERSON.get(name);
    const guest = PORCH_GUEST_PROFILES[name];
    const gift = COMPANION_PATRONAGE_DATA[name];
    assert.ok(gateNoteBody({from:name,kind:'first'}).includes(phrase), name);
    assert.equal(gateNoteBody({from:name,kind:'first',cold:true}),note.coldBody);
    assert.equal(gateNoteBody({from:name,kind:'reply'}),note.reply);
    assert.ok(note.againReply && note.againReply.length <= 90);
    for (const t of note.againTemplates) {
      assert.ok(t.includes('{cat}') && t.includes('{qty}'), name);
    }
    const lines = [note.body,note.coldBody,note.reply,note.againReply,...note.againTemplates,
      ...guest.ex,guest.favor.q,...gift.keepsake.quotes,...gift.project.quotes];
    for (const line of lines) {
      if (polite.has(name)) assert.match(line, /(?:요|니다|니까|시오)(?=[.⋯?!”]|$)/u, name+' '+line);
      else assert.doesNotMatch(line, /(?:요|니다|니까요|습니까|시오|주이소|예요|습니더|네예|게예)(?=[.⋯?!”]|$)/u, name+' '+line);
    }
  }
  assert.doesNotMatch(COMPANION_PATRONAGE_DATA.단우주.keepsake.quotes.join(' '), /약속|같이 걸어/u);
  assert.doesNotMatch(GATE_NOTE_BY_PERSON.get('모세').body, /성소|홍여울/u);
});

test('일반 선물의 호감 계산과 인물별 4가지 반응을 구분한다', () => {
  const voices = new Set();
  for (const name of Object.keys(requests)) {
    const taste = tasteProfileFor(name);
    for (const [tier,tag,points] of [['love',taste.loves[0],16],['like',taste.likes[0],13],
      ['neutral',null,10],['dislike',taste.dislikes[0],-3]]) {
      const got = evaluateGiftReaction(name,{name:'물건',tasteTag:tag},10);
      assert.equal(got.reaction,tier,name);
      assert.equal(got.points,points,name);
      assert.match(got.prose,/^“.+”/u,name);
      if (!polite.has(name)) assert.doesNotMatch(got.prose, /(?:요|니다|시오|주이소|습니더|네예|게예)(?=[.⋯?!”])/u,name);
      voices.add(got.prose);
    }
  }
  assert.equal(voices.size, 44);
  assert.match(evaluateGiftReaction('단우주',{name:'선물',tasteTag:'sweet'},10).prose,/싫어/u);
  assert.match(evaluateGiftReaction('권파도',{name:'선물',tasteTag:'hearty'},10).prose,/우째/u);
});
