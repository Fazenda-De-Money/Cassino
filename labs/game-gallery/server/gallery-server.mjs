import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { ACQUISITION_OPTIONS, DECISIONS, GAMES, SECTIONS, getGameById } from './catalog.mjs';
import {
  exportEvaluationsMarkdown,
  readEvaluations,
  resetEvaluations,
  writeEvaluation,
} from './evaluations.mjs';
import { launchVfairGame } from './vfair-bridge.mjs';

const LAB_ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC_DIR = path.join(LAB_ROOT, 'public');
const HOST = '127.0.0.1';
const GALLERY_PORT = 4308;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.wasm': 'application/wasm',
  '.md': 'text/markdown; charset=utf-8',
};

const STATIC_APPS = [
  { port: 4321, name: 'vfair-limbo-web', dir: path.join(LAB_ROOT, 'vendor/vfair-games/dist/apps/limbo-web'), spa: true },
  { port: 4322, name: 'vfair-mines-web', dir: path.join(LAB_ROOT, 'vendor/vfair-games/dist/apps/mines-web'), spa: true },
  { port: 4323, name: 'vfair-plinko-web', dir: path.join(LAB_ROOT, 'vendor/vfair-games/dist/apps/plinko-web'), spa: true },
  { port: 4331, name: 'stake-lines', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/lines/build'), spa: true },
  { port: 4332, name: 'stake-ways', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/ways/build'), spa: true },
  { port: 4333, name: 'stake-cluster', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/cluster/build'), spa: true },
  { port: 4334, name: 'stake-scatter', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/scatter/build'), spa: true },
  { port: 4335, name: 'stake-price', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/price/build'), spa: true },
  { port: 4336, name: 'stake-number-picker', dir: path.join(LAB_ROOT, 'vendor/stake-web-sdk/apps/number-picker/build'), spa: true },
  { port: 4341, name: 'ansonh-plinko', dir: path.join(LAB_ROOT, 'vendor/plinko-ansonh/build'), spa: true },
  { port: 4343, name: 'pixi-reels-site', dir: path.join(LAB_ROOT, 'vendor/pixi-reels/apps/site/dist'), spa: false },
  { port: 4344, name: 'payline', dir: path.join(LAB_ROOT, 'vendor/payline/dist'), spa: true },
];

let optionalHandlers = null;
async function getOptionalHandlers() {
  if (optionalHandlers) return optionalHandlers;
  const loaded = {};
  const rgsPath = path.join(import.meta.dirname, 'stake-rgs-mock.mjs');
  if (fs.existsSync(rgsPath)) {
    loaded.stakeRgs = await import(rgsPath);
  }
  optionalHandlers = loaded;
  return optionalHandlers;
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) reject(new Error('Body muito grande'));
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function serveFile(res, rootDir, relPath, spaFallback = false) {
  const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let full = path.join(rootDir, safeRel);
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    full = path.join(full, 'index.html');
  }
  if (!fs.existsSync(full)) {
    const htmlAlt = full.endsWith('/') ? `${full}index.html` : `${full}.html`;
    if (fs.existsSync(htmlAlt) && fs.statSync(htmlAlt).isFile()) {
      full = htmlAlt;
    } else if (spaFallback && !path.extname(safeRel)) {
      full = path.join(rootDir, 'index.html');
    } else {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
  }
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return res.end('Not found');
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, {
    'content-type': MIME[ext] || 'application/octet-stream',
    'access-control-allow-origin': '*',
    'cache-control': 'no-cache',
  });
  fs.createReadStream(full).pipe(res);
}

function runMathSdk(game, mode = 'base', seed = 1) {
  const py = path.join(LAB_ROOT, '.venv/bin/python');
  const script = path.join(LAB_ROOT, 'scripts/math_sdk_runner.py');
  return new Promise((resolve, reject) => {
    execFile(py, [script, '--game', game, '--mode', mode, '--seed', String(seed)], { timeout: 25000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(stderr || err.message));
      try { resolve(JSON.parse(stdout)); } catch (e) { reject(new Error(`JSON inválido do Math SDK: ${e.message}`)); }
    });
  });
}

const mainServer = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,authorization',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${HOST}:${GALLERY_PORT}`);
  const p = url.pathname;

  try {
    if (p === '/api/health') {
      return sendJson(res, 200, { ok: true, port: GALLERY_PORT });
    }
    if (p === '/api/catalog' && req.method === 'GET') {
      return sendJson(res, 200, {
        sections: SECTIONS,
        games: GAMES,
        decisions: DECISIONS,
        acquisitionOptions: ACQUISITION_OPTIONS,
      });
    }
    if (p === '/api/evaluations' && req.method === 'GET') {
      return sendJson(res, 200, readEvaluations());
    }
    if (p === '/api/evaluations' && req.method === 'DELETE') {
      return sendJson(res, 200, resetEvaluations());
    }
    if (p.startsWith('/api/evaluations/') && p !== '/api/evaluations/export.md' && req.method === 'PUT') {
      const id = decodeURIComponent(p.slice('/api/evaluations/'.length));
      const body = await readJsonBody(req);
      return sendJson(res, 200, writeEvaluation(id, body));
    }
    if (p === '/api/evaluations/export.md' && req.method === 'GET') {
      const md = exportEvaluationsMarkdown();
      res.writeHead(200, {
        'content-type': 'text/markdown; charset=utf-8',
        'content-disposition': 'inline; filename="core-zero-avaliacao-jogos.md"',
      });
      return res.end(md);
    }
    if (p.startsWith('/api/resolve/') && req.method === 'GET') {
      const id = decodeURIComponent(p.slice('/api/resolve/'.length));
      if (id === 'fortune-tiger-web') {
        return sendJson(res, 200, {
          id: 'fortune-tiger-web',
          name: 'Fortune Tiger',
          iframeUrl: '/fortune-tiger-web?clean=1',
        });
      }
      const game = getGameById(id);
      if (!game) return sendJson(res, 404, { error: 'Jogo não encontrado' });
      let iframeUrl = game.targetUrl || '';
      if (game.vfairGameId) {
        iframeUrl = await launchVfairGame(game.vfairGameId);
      }
      return sendJson(res, 200, { ...game, iframeUrl });
    }
    if (p.startsWith('/api/math-sdk/') && p.endsWith('/simulate') && req.method === 'POST') {
      const parts = p.split('/');
      const gameName = decodeURIComponent(parts[3] || '');
      const body = await readJsonBody(req);
      const data = await runMathSdk(gameName, body.mode || 'base', body.seed ?? Math.floor(Math.random() * 9999) + 1);
      return sendJson(res, 200, data);
    }
    if (p.startsWith('/api/stake-rgs/')) {
      const handlers = await getOptionalHandlers();
      if (handlers.stakeRgs) {
        return await handlers.stakeRgs.handleStakeRgs(req, res, url, readJsonBody, sendJson, runMathSdk);
      }
      return sendJson(res, 503, { error: 'Mock RGS ainda não inicializado' });
    }
    if (p === '/api/desktop/launch/fortune-tiger-sim' && req.method === 'POST') {
      const launcher = path.join(LAB_ROOT, 'launch-fortune-tiger-desktop.sh');
      if (!fs.existsSync(launcher)) {
        return sendJson(res, 404, { ok: false, error: 'Launcher desktop não configurado ainda' });
      }
      const child = spawn('bash', [launcher], {
        detached: true,
        stdio: 'ignore',
        env: { ...process.env, DISPLAY: process.env.DISPLAY || ':0' },
      });
      child.unref();
      return sendJson(res, 200, { ok: true, pid: child.pid });
    }

    if (p === '/' || p === '/index.html') {
      return serveFile(res, PUBLIC_DIR, 'index.html', false);
    }
    if (p === '/mobile' || p === '/mobile/') {
      return serveFile(res, PUBLIC_DIR, 'mobile.html', false);
    }
    if (p.startsWith('/mobile/play/')) {
      return serveFile(res, PUBLIC_DIR, 'mobile-play.html', false);
    }
    if (p.startsWith('/play/')) {
      return serveFile(res, PUBLIC_DIR, 'play.html', false);
    }
    if (p.startsWith('/math-viewer/')) {
      return serveFile(res, PUBLIC_DIR, 'math-viewer.html', false);
    }
    if (p === '/fortune-tiger-web') {
      return serveFile(res, PUBLIC_DIR, 'fortune-tiger-web.html', false);
    }

    return serveFile(res, PUBLIC_DIR, p.replace(/^\/+/, ''), false);
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
  }
});

mainServer.listen(GALLERY_PORT, HOST, () => {
  console.log(`[gallery-server] Galeria ouvindo em http://${HOST}:${GALLERY_PORT}`);
});

for (const app of STATIC_APPS) {
  if (!fs.existsSync(app.dir)) {
    continue;
  }
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url || '/', `http://${HOST}:${app.port}`);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    serveFile(res, app.dir, rel, app.spa);
  });
  srv.listen(app.port, HOST, () => {
    console.log(`[gallery-server] App "${app.name}" ouvindo em http://${HOST}:${app.port}`);
  });
}
