import assert from 'node:assert/strict';
import test from 'node:test';
import {PLACES} from '../dist/game/data.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {
  RANDOM_MAIL_CATEGORIES,
  RANDOM_MAIL_TEMPLATES,
  attachJosa,
  composeRandomLetter,
  randomMailStats,
  validateRandomMailTemplates,
} from '../dist/game/random-mail-data.js';

const CONTEXTS = [
  {등반자: '여울', 거점: '길드 우편함', 장소: '문턱도시', 날씨: '가랑비 오는 날', 요일: '월', 계절: '겨울', 날짜: '12월 7일', 월: '12', 번호: '7', 층: '23', 구역: '붉은소금 협곡', 직업: '상인', 고양이: '보리', 주거도시: '종문성', 거처: '맷돌골 화덕 옆 방'},
  {등반자: '한결', 거점: '편지 나무', 장소: '네갈래', 날씨: '맑은 밤', 요일: '토', 계절: '봄', 날짜: '4월 2일', 월: '4', 번호: '3', 층: '104', 구역: '천장의 바다', 직업: '궁수', 고양이: '달래', 주거도시: '비늘못', 거처: '차밭 아래 기와 별채'},
];

test('잡우편 자료는 정본 장소·직업만 쓰고 형식 검사를 모두 통과한다', () => {
  const problems = validateRandomMailTemplates(RANDOM_MAIL_TEMPLATES, {
    placeIds: new Set(PLACES.map(p => p.id)),
    jobIds: new Set(JOB_CATALOG.map(j => j.id)),
  });
  assert.deepEqual(problems, []);
});

test('잡우편은 14갈래 모두 채워져 있고 200종을 넘는다', () => {
  const {total, byCat} = randomMailStats();
  assert.ok(total >= 200, `잡우편 ${total}종`);
  for (const cat of Object.keys(RANDOM_MAIL_CATEGORIES)) {
    assert.ok((byCat[cat] || 0) >= 5, `${cat} 갈래가 5종보다 적다`);
  }
});

test('모든 종이 빈칸 없이 원고로 조합되고, 같은 씨앗이면 같은 원고가 나온다', () => {
  for (const t of RANDOM_MAIL_TEMPLATES) {
    for (const ctx of CONTEXTS) {
      for (let s = 0; s < 12; s++) {
        const letter = composeRandomLetter(t, ctx, `slot|${t.id}|${s}`);
        const all = [letter.from, letter.subject, letter.envelope, letter.greeting, ...letter.paragraphs, letter.closing, letter.signature, letter.postscript].join('\n');
        assert.ok(letter.paragraphs.length > 0, `${t.id}: 본문이 비었다`);
        assert.doesNotMatch(all, /[{}]/u, `${t.id}: 채우지 못한 빈칸`);
        assert.ok(letter.gist.length <= 60, `${t.id}: 요지가 길다`);
      }
      const a = composeRandomLetter(t, ctx, 'same-seed');
      const b = composeRandomLetter(t, ctx, 'same-seed');
      assert.deepEqual(a, b, `${t.id}: 같은 씨앗인데 원고가 다르다`);
    }
  }
});

test('할인 쪽지는 3닢 이하이고, 본문에 적힌 닢과 같은 값을 쓴다', () => {
  for (const t of RANDOM_MAIL_TEMPLATES.filter(x => x.coupon)) {
    const letter = composeRandomLetter(t, CONTEXTS[0], 'coupon-check');
    const off = typeof t.coupon.off === 'string' ? letter.vars[t.coupon.off] : t.coupon.off;
    assert.ok(off >= 1 && off <= 3, `${t.id}: 할인 ${off}닢`);
    assert.ok(letter.paragraphs.some(p => p.includes(`${off}닢`)), `${t.id}: 본문에 ${off}닢이 없다`);
  }
});

test('조사는 받침에 맞춰 붙는다', () => {
  assert.equal(attachJosa('상인', '가'), '상인이');
  assert.equal(attachJosa('궁수', '이'), '궁수가');
  assert.equal(attachJosa('기계공', '로'), '기계공으로');
  assert.equal(attachJosa('물길', '으로'), '물길로');
  assert.equal(attachJosa('23', '을'), '23을');
  assert.equal(attachJosa('마법사', '이라'), '마법사라');
});
