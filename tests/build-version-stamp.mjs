import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  buildInfoFrom,
  formatKstParts,
  resolveBuildInfo,
  stampBuildVersionInHtml,
} from '../scripts/build-info.mjs';
import {accountView, buildVersionStamp} from '../dist/ui/account.js';

const root = new URL('..', import.meta.url);

test('formatKstParts converts UTC and offset timestamps into KST display strings', () => {
  assert.deepEqual(formatKstParts('2026-12-13T00:36:15Z'), {
    short: '12.13 09:36',
    full: '2026-12-13 09:36 KST',
  });
  assert.deepEqual(formatKstParts('2026-12-13T09:36:15+09:00'), {
    short: '12.13 09:36',
    full: '2026-12-13 09:36 KST',
  });
  assert.equal(formatKstParts('not-a-date'), null);
});

test('buildInfoFrom formats short SHA + KST timestamp and handles missing timestamp or SHA', () => {
  const full = buildInfoFrom({
    sha: 'B5CE4AC6C75B2260B493AFAA31206FFA5DD94944',
    committedAt: '2026-12-13T09:36:15+09:00',
  });
  assert.equal(full.shortSha, 'b5ce4ac');
  assert.equal(full.label, 'b5ce4ac · 12.13 09:36');
  assert.equal(full.title, '빌드 b5ce4ac (2026-12-13 09:36 KST)');

  const shaOnly = buildInfoFrom({sha: 'b5ce4ac'});
  assert.equal(shaOnly.label, 'b5ce4ac');
  assert.equal(shaOnly.title, '빌드 b5ce4ac');

  const empty = buildInfoFrom({sha: 'invalid'});
  assert.equal(empty.label, '');
  assert.equal(empty.title, '');
});

test('resolveBuildInfo reads current git HEAD commit and timestamp', () => {
  const info = resolveBuildInfo({cwd: new URL('..', import.meta.url)});
  assert.match(info.shortSha, /^[0-9a-f]{7}$/u);
  assert.match(info.label, /^[0-9a-f]{7} · \d{2}\.\d{2} \d{2}:\d{2}$/u);
});

test('stampBuildVersionInHtml populates the boot skeleton stamp safely', () => {
  const indexHtml = readFileSync(new URL('./dist/index.html', root), 'utf8');
  assert.match(indexHtml, /<span class="build-version-stamp" data-build-version aria-hidden="true"><\/span>/);

  const info = buildInfoFrom({sha: 'b5ce4ac6c75b2260', committedAt: '2026-12-13T09:36:15+09:00'});
  const stamped = stampBuildVersionInHtml(indexHtml, info);
  assert.ok(stamped.includes(
    '<span class="build-version-stamp" data-build-version aria-hidden="true" title="빌드 b5ce4ac (2026-12-13 09:36 KST)">b5ce4ac · 12.13 09:36</span>',
  ));
});

test('buildVersionStamp renders escaped markup and omits empty labels', () => {
  assert.equal(buildVersionStamp({label: '', title: ''}), '');
  const html = buildVersionStamp({label: 'b5ce4ac · 12.13 09:36', title: '빌드 <test>'});
  assert.equal(
    html,
    '<span class="build-version-stamp" data-build-version aria-hidden="true" title="빌드 &lt;test&gt;">b5ce4ac · 12.13 09:36</span>',
  );
  // Raw unbuilt accountView renders cleanly without broken placeholder text.
  const loadingMarkup = accountView({user: {email: 'a@b.test'}, resuming: true});
  assert.doesNotMatch(loadingMarkup, /undefined|null/);
});
