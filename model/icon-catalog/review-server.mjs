import http from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {dirname, extname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const ITEMS_DIR = join(ROOT, 'dist', 'assets', 'icon-db', 'items');
const DATA_JSON = join(HERE, 'items_expansion_review.json');
const DATA_CSV = join(HERE, 'items_expansion_review.csv');
const HTML_PATH = join(HERE, 'review-editor.html');
const PORT = Number(process.env.PORT || 4177);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.csv': 'text/csv; charset=utf-8',
};

function toCsv(rows) {
  const cols = ['id', 'file', 'status', 'old_id', 'category', 'subcategory', 'name_ko', 'note', 'edited'];
  const esc = v => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [cols.join(',')];
  for (const r of rows) {
    lines.push(cols.map(c => esc(r[c])).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    const p = url.pathname;

    if (req.method === 'GET' && (p === '/' || p === '/index.html' || p === '/review-editor.html')) {
      const html = await readFile(HTML_PATH);
      res.writeHead(200, {'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache'});
      res.end(html);
      return;
    }

    if (req.method === 'GET' && p === '/api/data') {
      const json = await readFile(DATA_JSON);
      res.writeHead(200, {'Content-Type': MIME['.json'], 'Cache-Control': 'no-cache'});
      res.end(json);
      return;
    }

    if (req.method === 'POST' && p === '/api/save') {
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const raw = Buffer.concat(chunks).toString('utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        res.writeHead(400, {'Content-Type': MIME['.json']});
        res.end(JSON.stringify({ok: false, error: 'Expected array'}));
        return;
      }
      await writeFile(DATA_JSON, JSON.stringify(parsed, null, 2) + '\n', 'utf8');
      await writeFile(DATA_CSV, toCsv(parsed), 'utf8');
      res.writeHead(200, {'Content-Type': MIME['.json']});
      res.end(JSON.stringify({ok: true, count: parsed.length, savedAt: new Date().toISOString()}));
      return;
    }

    if (req.method === 'GET' && p.startsWith('/items/')) {
      const name = p.slice('/items/'.length);
      if (!/^[a-zA-Z0-9_.-]+\.png$/.test(name)) {
        res.writeHead(400);
        res.end('Bad filename');
        return;
      }
      const img = await readFile(join(ITEMS_DIR, name));
      res.writeHead(200, {'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600'});
      res.end(img);
      return;
    }

    res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'});
    res.end('Not found');
  } catch (err) {
    res.writeHead(500, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify({ok: false, error: String(err?.message || err)}));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Icon review editor running at http://127.0.0.1:${PORT}/`);
});
