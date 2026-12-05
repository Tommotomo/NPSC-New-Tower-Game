import test from 'node:test';
import assert from 'node:assert/strict';

// 리뉴얼 화면 결에서만 화면 글자의 영문 약어·옛 표지를 한글로 바꾼다.
test('renewal copy rewrites on-screen abbreviations but leaves drafts and other themes alone', async () => {
  const {renewalCopy, renewalText} = await import('../dist/ui/shared.js');
  const html = '<div title="STR 11"><h3>[ T-971 // 돛나루 ]</h3><b>기본 INT +2 · WIS +1</b><textarea name="draft">STR T-9</textarea><wa-option value="z01">Z01 녹종의 숲</wa-option></div>';
  assert.equal(renewalCopy(html), html, '다른 화면 결에서는 바꾸지 않는다');
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try {
    const out = renewalCopy(html);
    assert.match(out, /title="근력 11"/);
    assert.match(out, /<h3>971턴 · 돛나루<\/h3>/);
    assert.match(out, /기본 지능 \+2 · 지혜 \+1/);
    assert.match(out, /<textarea name="draft">STR T-9<\/textarea>/, '쓰던 글은 그대로 둔다');
    assert.match(out, /<wa-option value="z01">녹종의 숲<\/wa-option>/);
    assert.equal(renewalText('INTO'), 'INTO');
    assert.equal(renewalText('SYSTEM'), '기록');
    assert.equal(renewalText('NEXT · Lv.100 최종 각성'), '다음 · Lv.100 최종 각성');
  } finally { delete globalThis.document; }
});
