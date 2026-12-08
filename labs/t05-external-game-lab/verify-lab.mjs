import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LAB_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(LAB_DIR, '../..');
const PORT = Number(process.env.T05_PORT ?? 3505);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const sha256File = (absPath) =>
  crypto.createHash('sha256').update(fs.readFileSync(absPath)).digest('hex');

const manifestPath = path.join(LAB_DIR, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const manifestSigLine = fs.readFileSync(path.join(LAB_DIR, 'manifest.json.sha256'), 'utf8').trim();
const [expectedManifestHash, expectedManifestFile] = manifestSigLine.split(/\s+/);

assert.equal(expectedManifestFile, 'manifest.json', 'manifest.json.sha256 deve referenciar manifest.json');
assert.equal(sha256File(manifestPath), expectedManifestHash, 'SHA-256 de manifest.json divergente');

for (const [relPath, expectedHash] of Object.entries(manifest.sha256)) {
  const actualHash = sha256File(path.join(ROOT_DIR, relPath));
  assert.equal(actualHash, expectedHash, `SHA-256 divergente para ${relPath}`);
}

const sdkPkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'consumer-lab/package.json'), 'utf8'));
assert.equal(sdkPkg.version, '0.2.0', 'SDK consumer-lab deve permanecer em 0.2.0');

const eventBook = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'contracts/event-book-v1.schema.json'), 'utf8'));
assert.equal(eventBook.properties.real_money_enabled.const, false, 'real_money_enabled deve ser false');
assert.equal(eventBook.properties.experimental_only.const, true, 'experimental_only deve ser true');
assert.equal(eventBook.properties.currency.const, 'FCRED', 'currency deve ser FCRED');

const serverSrc = fs.readFileSync(path.join(LAB_DIR, 'server.mjs'), 'utf8');
assert.match(serverSrc, /127\.0\.0\.1/, 'server.mjs deve fazer bind em 127.0.0.1');
for (const forbidden of ['0.0.0.0', '5435', '5438', '5442', '6389', 'CAIS', 'service_role']) {
  assert.equal(serverSrc.includes(forbidden), false, `server.mjs contém referência proibida: ${forbidden}`);
}

const proc = spawn(process.execPath, [path.join(LAB_DIR, 'server.mjs')], {
  env: { ...process.env, T05_HOST: '127.0.0.1', T05_PORT: String(PORT) },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const waitReady = () => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timeout iniciando t05-lab')), 5000);
  proc.stdout.on('data', (chunk) => {
    if (String(chunk).includes('listening on')) {
      clearTimeout(timer);
      resolve();
    }
  });
  proc.stderr.on('data', (chunk) => {
    clearTimeout(timer);
    reject(new Error(String(chunk)));
  });
});

try {
  await waitReady();
  const healthRes = await fetch(`${BASE_URL}/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.terminal, '05');
  assert.equal(health.real_money_enabled, false);
  assert.equal(health.sdk_version, '0.2.0');
  assert.equal(health.event_book_schema, 'event-book-v1');

  const manifestRes = await fetch(`${BASE_URL}/api/manifest`);
  assert.equal(manifestRes.status, 200);
  const remoteManifest = await manifestRes.json();
  assert.equal(remoteManifest.terminal, '05');

  const htmlRes = await fetch(`${BASE_URL}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Terminal 05/);

  const notFoundRes = await fetch(`${BASE_URL}/nao-existe`);
  assert.equal(notFoundRes.status, 404);
  console.log('[t05-verify] OK: SHA-256, contratos 0.2.0/EventBook V1, isolamento e HTTP 127.0.0.1:3505 validados.');
} finally {
  proc.kill('SIGTERM');
  await new Promise((resolve) => proc.once('exit', resolve));
}
