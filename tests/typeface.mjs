import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {test} from 'node:test';

const ui = new URL('../dist/ui/', import.meta.url);
const read = name => readFile(new URL(name, ui), 'utf8');
// 글꼴 견주기 · 전투 미리보기 · 장면 디자인 견본은 게임 화면이 아니라서 뺀다.
const skipped = name => /font-preview|combat-preview|^scene\/design-/u.test(name);
async function styleSheets(dir = '') {
  const out = [];
  for (const entry of await readdir(new URL(dir, ui), {withFileTypes:true})) {
    if (entry.isDirectory()) out.push(...await styleSheets(dir + entry.name + '/'));
    else if (entry.name.endsWith('.css') && !skipped(dir + entry.name)) out.push(dir + entry.name);
  }
  return out;
}

test('글꼴 묶음에 기기 기본 고딕 이름을 두지 않는다 (페이퍼로지와 포인트 글꼴만)', async () => {
  const banned = /(?:^|[\s,(])(?:"?SUIT"?|"?Pretendard"?|"Noto Sans CJK KR"|"Noto Sans KR"|"Apple SD Gothic Neo"|"Malgun Gothic"|system-ui|Inter|Arial|Helvetica)\s*(?:,|\)|$|!)/u;
  const found = [];
  for (const name of await styleSheets()) {
    const css = await read(name);
    for (const match of css.matchAll(/(?:--[\w-]+|font-family|font)\s*:\s*([^;{}]+)/gu)) {
      if (banned.test(match[1])) found.push(name + ' · ' + match[0].trim().slice(0, 90));
    }
  }
  assert.deepEqual(found, []);
  assert.match(await read('d3-theme.css'), /--d3-ui:"Paperlogy","페이퍼로지",sans-serif;/u);
});

test('페이퍼로지의 굵기 하나를 받지 못하면 다른 굵기의 페이퍼로지로 넘어간다', async () => {
  let faces = 0;
  for (const name of ['tactical-dossier.css', 'tooltip.css', 'scene-refinement.css']) {
    const css = await read(name);
    for (const [, body] of css.matchAll(/@font-face\s*\{([^}]+)\}/gu)) {
      if (!/font-family:\s*"Paperlogy(?: Scene Black)?"/u.test(body)) continue;
      faces += 1;
      const files = [...body.matchAll(/url\("\.\.\/assets\/fonts\/comparison\/(Paperlogy-\w+)\.woff2(?:\?again)?"\)/gu)].map(match => match[1]);
      assert.ok(new Set(files).size >= 2, name + ': 굵기마다 대신 쓸 페이퍼로지 파일이 하나 이상 있어야 한다\n' + body);
      assert.ok(/Paperlogy-(?:4Regular|5Medium)$/u.test(files.at(-1)), '마지막 자리는 기본 굵기 파일');
      for (const file of new Set(files)) await readFile(new URL('../assets/fonts/comparison/' + file + '.woff2', ui));
    }
  }
  assert.equal(faces, 11);
  const app = await readFile(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /\[400,500,600,700,800,900\]\.map\(weight => \[weight \+ ' 16px "Paperlogy"','가'\]\)/u, '시작할 때 모든 굵기를 미리 받는다');
  assert.match(app, /document\.fonts\.load\(font,sample\)/u);
});

test('멍냥이 얼굴 아이콘은 원본 16px의 정수배로만 쓴다 (목록은 2배)', async () => {
  for (const name of ['cats.js', 'yard.js', 'ranch.js']) {
    const source = await read(name);
    for (const [, size] of source.matchAll(/animalIcon\([^)]*?\{size:(\d+)/gu)) assert.equal(Number(size) % 16, 0, name + ' · ' + size + 'px');
  }
  const cats = await read('cats.js');
  assert.ok(!/animalIcon\([^)]*?\{size:(?:24|28)/u.test(cats));
  assert.match(await read('yard.css'), /\.yard-pet-duty-empty \{ flex: none; width: 32px; height: 32px;/u);
});
