import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAB_DIR = path.dirname(fileURLToPath(import.meta.url));
const MANIFEST_PATH = path.join(LAB_DIR, 'manifest.json');
const HOST = process.env.T05_HOST ?? '127.0.0.1';
const PORT = Number(process.env.T05_PORT ?? 3505);

if (HOST !== '127.0.0.1') {
  throw new Error(`Bind proibido fora de loopback: ${HOST}`);
}

const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

const renderHtml = () => `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Esmeralda Bet — Terminal 05 Game Lab</title>
  <style>
    :root { color-scheme: dark; --bg: #07120e; --card: #0d211a; --line: #1c4738; --fg: #ecf7f2; --muted: #9bc2b2; --acc: #24c685; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); padding: 24px; line-height: 1.5; }
    main { max-width: 820px; margin: 0 auto; display: grid; gap: 16px; }
    .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 18px; }
    h1 { margin: 0 0 8px; font-size: 1.35rem; color: var(--acc); }
    ul { margin: 8px 0 0; padding-left: 20px; color: var(--muted); }
    code { color: #d8fff0; font-family: ui-monospace, monospace; }
    #t05-stage { min-height: 120px; border: 1px dashed var(--line); border-radius: 8px; display: grid; place-items: center; color: var(--muted); }
  </style>
</head>
<body>
  <main>
    <section class="card">
      <h1>Esmeralda Bet — Terminal 05 (External Game Lab)</h1>
      <p>Ambiente local isolado em <code>127.0.0.1:${PORT}</code> para pesquisa, protótipos sintéticos e integração.</p>
      <ul>
        <li>Modo: <code>SYNTHETIC_ONLY</code> (<code>real_money_enabled: false</code>)</li>
        <li>Contratos preservados: <code>@core-zero/consumer-lab@0.2.0</code> + <code>event-book-v1</code></li>
        <li>Publicação remota: bloqueada (<code>REMOTE_PUBLICATION = FALSE</code>)</li>
        <li>Endpoints locais: <code>/health</code> e <code>/api/manifest</code></li>
      </ul>
    </section>
    <section class="card">
      <div id="t05-stage" data-ready="true">Palco isolado do Terminal 05 pronto para protótipos sintéticos.</div>
    </section>
  </main>
</body>
</html>`;

const sendJson = (res, status, body) => {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url ?? '/').split('?')[0];
  if (req.method !== 'GET') {
    return sendJson(res, 405, JSON.stringify({ error: 'method_not_allowed' }));
  }
  if (urlPath === '/health') {
    return sendJson(res, 200, JSON.stringify({
      ok: true,
      terminal: '05',
      role: 'EXTERNAL_GAME_SPECIALIST',
      host: HOST,
      port: PORT,
      synthetic_only: true,
      real_money_enabled: false,
      remote_publication: false,
      sdk_version: '0.2.0',
      event_book_schema: 'event-book-v1',
    }));
  }
  if (urlPath === '/api/manifest') {
    const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
    return sendJson(res, 200, raw);
  }
  if (urlPath === '/') {
    res.writeHead(200, { ...HEADERS, 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderHtml());
  }
  return sendJson(res, 404, JSON.stringify({ error: 'not_found' }));
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`[t05-lab] listening on http://${HOST}:${PORT}`);
});
