import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(LAB_DIR, '../..');
const PUBLIC_DIR = path.join(LAB_DIR, 'public');
const MANIFEST_PATH = path.join(LAB_DIR, 'manifest.json');
const CATALOG_PATH = path.join(ROOT_DIR, 'research/t05-mission-01e/catalog-inventory.json');
const IMPERIAL_ART_DIR = path.join(ROOT_DIR, 'apps/player/public/art/imperial-tiger');
const HOST = process.env.T05_HOST ?? '127.0.0.1';
const PORT = Number(process.env.T05_PORT ?? 3505);

if (HOST !== '127.0.0.1') {
  throw new Error(`Bind proibido fora de loopback: ${HOST}`);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
};

const send = (res, status, type, body) => {
  res.writeHead(status, { ...HEADERS, 'Content-Type': type });
  res.end(body);
};

const serveFile = (res, absPath) => {
  if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    return send(res, 404, MIME['.json'], JSON.stringify({ error: 'not_found' }));
  }
  const ext = path.extname(absPath).toLowerCase();
  return send(res, 200, MIME[ext] ?? 'application/octet-stream', fs.readFileSync(absPath));
};

const server = http.createServer((req, res) => {
  if (req.method !== 'GET') {
    return send(res, 405, MIME['.json'], JSON.stringify({ error: 'method_not_allowed' }));
  }
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (urlPath === '/health') {
    return send(res, 200, MIME['.json'], JSON.stringify({
      ok: true, terminal: '05', role: 'EXTERNAL_GAME_SPECIALIST', host: HOST, port: PORT,
      synthetic_only: true, real_money_enabled: false, remote_publication: false,
      sdk_version: '0.2.0', event_book_schema: 'event-book-v1',
    }));
  }
  if (urlPath === '/api/manifest') return serveFile(res, MANIFEST_PATH);
  if (urlPath === '/api/catalog') return serveFile(res, CATALOG_PATH);
  if (urlPath === '/' || urlPath === '/index.html') return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));

  if (urlPath.startsWith('/games/fortune-tiger/art/')) {
    const rel = urlPath.slice('/games/fortune-tiger/art/'.length);
    const artFile = path.resolve(IMPERIAL_ART_DIR, rel);
    if (!artFile.startsWith(IMPERIAL_ART_DIR + path.sep)) {
      return send(res, 403, MIME['.json'], JSON.stringify({ error: 'forbidden' }));
    }
    return serveFile(res, artFile);
  }

  const gameRoute = urlPath.match(/^\/games\/([a-z0-9-]+)\/?$/);
  if (gameRoute) {
    const slug = gameRoute[1];
    const implIndex = path.join(PUBLIC_DIR, 'games', slug, 'index.html');
    if (fs.existsSync(implIndex)) return serveFile(res, implIndex);
    return serveFile(res, path.join(PUBLIC_DIR, 'dossier.html'));
  }

  const candidate = path.resolve(PUBLIC_DIR, '.' + urlPath);
  if (!candidate.startsWith(PUBLIC_DIR + path.sep)) {
    return send(res, 403, MIME['.json'], JSON.stringify({ error: 'forbidden' }));
  }
  return serveFile(res, candidate);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`[t05-lab] listening on http://${HOST}:${PORT}`);
});
