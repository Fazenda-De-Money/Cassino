import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { validateEventBookSemantics } from '../../consumer-lab/src/index.ts';
import { SCENES } from './public/games/fortune-tiger/scenes.mjs';

const LAB_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(LAB_DIR, '../..');
const PORT = Number(process.env.T05_PORT ?? 3505);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const sha256File = (absPath) => crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');

const manifestPath = path.join(LAB_DIR, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const [expectedManifestHash, expectedManifestFile] = fs.readFileSync(path.join(LAB_DIR, 'manifest.json.sha256'), 'utf8').trim().split(/\s+/);
assert.equal(expectedManifestFile, 'manifest.json');
assert.equal(sha256File(manifestPath), expectedManifestHash, 'SHA-256 de manifest.json divergente');
for (const [relPath, expectedHash] of Object.entries(manifest.sha256)) {
  assert.equal(sha256File(path.join(ROOT_DIR, relPath)), expectedHash, `SHA-256 divergente para ${relPath}`);
}

const sdkPkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'consumer-lab/package.json'), 'utf8'));
assert.equal(sdkPkg.version, '0.2.0');
const eventBook = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'contracts/event-book-v1.schema.json'), 'utf8'));
assert.equal(eventBook.properties.real_money_enabled.const, false);
assert.equal(eventBook.properties.experimental_only.const, true);
assert.equal(eventBook.properties.currency.const, 'FCRED');

for (const scene of SCENES) {
  validateEventBookSemantics(scene.eventBook);
}

const serverSrc = fs.readFileSync(path.join(LAB_DIR, 'server.mjs'), 'utf8');
assert.match(serverSrc, /127\.0\.0\.1/);
for (const forbidden of ['0.0.0.0', '5435', '5438', '5442', '6389', 'CAIS', 'service_role']) {
  assert.equal(serverSrc.includes(forbidden), false, `Referência proibida em server.mjs: ${forbidden}`);
}

const proc = spawn(process.execPath, [path.join(LAB_DIR, 'server.mjs')], {
  env: { ...process.env, T05_HOST: '127.0.0.1', T05_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timeout iniciando t05-lab')), 5000);
  proc.stdout.on('data', (c) => { if (String(c).includes('listening on')) { clearTimeout(timer); resolve(); } });
  proc.stderr.on('data', (c) => { clearTimeout(timer); reject(new Error(String(c))); });
});

try {
  for (const route of ['/', '/health', '/api/manifest', '/api/catalog', '/games/fortune-tiger', '/games/fortune-ox', '/assets/covers/fortune-tiger.svg', '/games/fortune-tiger/assets/tiger-model-sheet.svg', '/games/fortune-tiger/art/backdrop.webp', '/games/fortune-tiger/art/idle.webp', '/games/fortune-tiger/art/symbols/tiger-wild.webp']) {
    const r = await fetch(`${BASE_URL}${route}`);
    assert.equal(r.status, 200, `Esperado HTTP 200 em ${route}, obtido ${r.status}`);
  }
  const health = await (await fetch(`${BASE_URL}/health`)).json();
  assert.equal(health.ok, true);
  assert.equal(health.real_money_enabled, false);
  const cat = await (await fetch(`${BASE_URL}/api/catalog`)).json();
  assert.equal(cat.total_titles, 58);
  assert.equal((await fetch(`${BASE_URL}/nao-existe`)).status, 404);
  console.log('[t05-verify] OK: SHA-256, 4 EventBooks SDK 0.2.0, catálogo 58 títulos, rotas e isolamento 127.0.0.1:3505 validados.');
} finally {
  proc.kill('SIGTERM');
  await new Promise((resolve) => proc.once('exit', resolve));
}
