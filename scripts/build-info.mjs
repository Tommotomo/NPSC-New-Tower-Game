import {execFileSync} from 'node:child_process';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const pad2 = value => String(value).padStart(2, '0');

export function formatKstParts(isoString) {
  if (!isoString) return null;
  const parsed = Date.parse(String(isoString));
  if (!Number.isFinite(parsed)) return null;
  const kst = new Date(parsed + KST_OFFSET_MS);
  const year = kst.getUTCFullYear();
  const month = pad2(kst.getUTCMonth() + 1);
  const day = pad2(kst.getUTCDate());
  const hour = pad2(kst.getUTCHours());
  const minute = pad2(kst.getUTCMinutes());
  return {
    short: `${month}.${day} ${hour}:${minute}`,
    full: `${year}-${month}-${day} ${hour}:${minute} KST`,
  };
}

function readGit(args, cwd) {
  try {
    return execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true}).trim();
  } catch {
    return '';
  }
}

export function buildInfoFrom({sha = '', committedAt = ''} = {}) {
  const cleanSha = /^[0-9a-f]{7,40}$/iu.test(String(sha).trim()) ? String(sha).trim().toLowerCase() : '';
  const shortSha = cleanSha ? cleanSha.slice(0, 7) : '';
  const kst = formatKstParts(committedAt);
  const label = shortSha ? (kst ? `${shortSha} · ${kst.short}` : shortSha) : '';
  const title = shortSha ? (kst ? `빌드 ${shortSha} (${kst.full})` : `빌드 ${shortSha}`) : '';
  return Object.freeze({
    sha: cleanSha,
    shortSha,
    committedAt: kst ? String(committedAt).trim() : '',
    label,
    title,
  });
}

export function resolveBuildInfo({cwd = process.cwd(), env = process.env} = {}) {
  const envSha = String(env.GITHUB_SHA || env.BUILD_COMMIT_SHA || '').trim();
  const sha = /^[0-9a-f]{7,40}$/iu.test(envSha) ? envSha : readGit(['rev-parse', 'HEAD'], cwd);
  const committedAt = String(env.BUILD_COMMITTED_AT || '').trim()
    || (sha ? readGit(['show', '-s', '--format=%cI', sha], cwd) : '')
    || readGit(['show', '-s', '--format=%cI', 'HEAD'], cwd);
  return buildInfoFrom({sha, committedAt});
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]));

export function stampBuildVersionInHtml(html, info) {
  if (!info?.label) return html;
  const titleAttr = info.title ? ` title="${escapeHtml(info.title)}"` : '';
  return html.replace(
    /<span class="build-version-stamp" data-build-version aria-hidden="true"><\/span>/gu,
    `<span class="build-version-stamp" data-build-version aria-hidden="true"${titleAttr}>${escapeHtml(info.label)}</span>`,
  );
}
