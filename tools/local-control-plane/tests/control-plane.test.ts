import { createServer } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadServiceManifest } from '../config/loader.js';
import { collectSystemHealth } from '../monitoring/probes.js';
import {
  appendStateHistoryIfChanged,
  readRecentStateHistory
} from '../monitoring/state-history.js';
import {
  resolveDependencyOrder,
  startService,
  stopOwnedService
} from '../runtime/supervisor.js';
import { redactLogLine } from '../commands/inspect.js';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'core-zero-cp-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe('Control Plane Local: Config, Supervisão, Segurança e Estados', () => {
  it('carrega manifesto real sem segredos, ordena dependências e classifica prometheus=NOT_CONFIGURED + player-frontend dinâmico', async () => {
    const loaded = loadServiceManifest();
    expect(loaded.manifest.localOnly).toBe(true);
    expect(loaded.manifest.realMoneyEnabled).toBe(false);

    const ordered = resolveDependencyOrder(loaded.manifest.services);
    const ids = ordered.map((s) => s.id);
    expect(ids.indexOf('postgres')).toBeLessThan(ids.indexOf('financial-core'));
    expect(ids.indexOf('redis')).toBeLessThan(ids.indexOf('financial-core'));
    expect(ids.indexOf('financial-core')).toBeLessThan(ids.indexOf('payment-simulator'));

    const health = await collectSystemHealth(loaded, { recordHistory: false });
    const player = health.services.find((s) => s.id === 'player-frontend');
    const game = health.services.find((s) => s.id === 'game-engine');
    const prom = health.services.find((s) => s.id === 'prometheus');
    expect(['ONLINE', 'DEGRADED', 'OFFLINE', 'NOT_CONFIGURED']).toContain(player?.status);
    expect(game?.originWorktree).toContain('core-zero-t02-game-engine');
    expect(prom?.status).toBe('NOT_CONFIGURED');

    const tmpHistoryDir = createTempDir();
    const histFile = resolve(tmpHistoryDir, 'state-history.jsonl');
    const firstWrite = appendStateHistoryIfChanged(histFile, {
      timestamp: '2026-12-03T00:00:00Z',
      envProfile: 'test',
      overallStatus: 'DEGRADED',
      services: { 'payment-simulator': 'ONLINE', 'game-engine': 'OFFLINE' }
    });
    const dupWrite = appendStateHistoryIfChanged(histFile, {
      timestamp: '2026-12-03T00:01:00Z',
      envProfile: 'test',
      overallStatus: 'DEGRADED',
      services: { 'payment-simulator': 'ONLINE', 'game-engine': 'OFFLINE' }
    });
    expect(firstWrite.appended).toBe(true);
    expect(dupWrite.appended).toBe(false);
    expect(readRecentStateHistory(histFile)).toHaveLength(1);
  });

  it('rejeita manifesto com bind 0.0.0.0 ou padrão de segredo', () => {
    const dir = createTempDir();
    const manifestPath = resolve(dir, 'bad.manifest.json');
    writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: '1.0',
        localOnly: true,
        realMoneyEnabled: false,
        defaultHost: '127.0.0.1',
        services: [
          {
            id: 'svc-public',
            name: 'Invalid',
            terminal: 'T4',
            kind: 'service',
            host: '0.0.0.0',
            port: 19999,
            worktreePath: dir,
            health: { type: 'tcp', timeoutMs: 500 }
          }
        ]
      })
    );
    expect(() => loadServiceManifest({ manifestPath, paymentsRoot: dir })).toThrow(
      /Host não-loopback proibido/
    );
  });

  it('inicia serviço próprio em porta efêmera, aguarda readiness, recusa matar processo externo e aplica shutdown gracioso', async () => {
    const dir = createTempDir();
    const stateDir = resolve(dir, '.local-control-plane');
    const srvScript = resolve(dir, 'ephemeral-http.mjs');
    writeFileSync(
      srvScript,
      `
import http from 'node:http';
const port = Number(process.env.TEST_PORT);
const srv = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ status: 'ok', url: req.url }));
});
process.on('SIGTERM', () => srv.close(() => process.exit(0)));
srv.listen(port, '127.0.0.1', () => console.log('listening on ' + port));
`
    );

    // Reserva duas portas efêmeras livres e cria um servidor "externo" não gerenciado
    const extServer = createServer((_, res) => {
      res.writeHead(200);
      res.end('ext');
    });
    await new Promise<void>((r) => extServer.listen(0, '127.0.0.1', r));
    const extPort = (extServer.address() as { port: number }).port;

    const probeSrv = createServer();
    await new Promise<void>((r) => probeSrv.listen(0, '127.0.0.1', r));
    const ownedPort = (probeSrv.address() as { port: number }).port;
    await new Promise<void>((r) => probeSrv.close(() => r()));

    const manifestPath = resolve(dir, 'test.manifest.json');
    const logPath = resolve(dir, 'owned.log');
    writeFileSync(
      manifestPath,
      JSON.stringify({
        schemaVersion: '1.0',
        localOnly: true,
        realMoneyEnabled: false,
        defaultHost: '127.0.0.1',
        services: [
          {
            id: 'owned-echo',
            name: 'Owned Echo',
            terminal: 'T4',
            kind: 'service',
            host: '127.0.0.1',
            port: ownedPort,
            worktreePath: dir,
            requiredPaths: [srvScript],
            requiredCommand: 'node',
            dependsOn: [],
            processMatchTokens: ['ephemeral-http.mjs'],
            health: { type: 'http', livenessPath: '/health', readinessPath: '/ready', expectedStatuses: [200], timeoutMs: 1000 },
            startTimeoutMs: 6000,
            stopGraceMs: 2500,
            logFile: logPath,
            start: { command: 'node', args: [srvScript], cwd: dir, env: { TEST_PORT: String(ownedPort) } }
          },
          {
            id: 'external-other',
            name: 'External Process',
            terminal: 'T1',
            kind: 'service',
            host: '127.0.0.1',
            port: extPort,
            worktreePath: dir,
            requiredPaths: [],
            dependsOn: [],
            processMatchTokens: [],
            health: { type: 'tcp', timeoutMs: 1000 }
          },
          {
            id: 'missing-mod',
            name: 'Missing Module',
            terminal: 'PLAYER',
            kind: 'frontend',
            host: '127.0.0.1',
            port: 39992,
            worktreePath: resolve(dir, 'does-not-exist'),
            requiredPaths: [resolve(dir, 'does-not-exist/package.json')],
            health: { type: 'http', livenessPath: '/', readinessPath: '/', expectedStatuses: [200], timeoutMs: 500 }
          }
        ]
      })
    );

    const loaded = loadServiceManifest({ manifestPath, paymentsRoot: dir });
    loaded.paths.stateDir = stateDir;
    loaded.paths.ownedPidsFile = resolve(stateDir, 'owned-pids.json');

    try {
      const startOwned = await startService(loaded, 'owned-echo');
      expect(startOwned.action).toBe('STARTED');
      expect(startOwned.pid).toBeGreaterThan(0);

      const startMissing = await startService(loaded, 'missing-mod');
      expect(startMissing.action).toBe('SKIPPED_NOT_CONFIGURED');

      const startExt = await startService(loaded, 'external-other');
      expect(startExt.action).toBe('ALREADY_RUNNING_EXTERNAL');

      const refuseStopExt = await stopOwnedService(loaded, 'external-other');
      expect(refuseStopExt.action).toBe('REFUSED_EXTERNAL_UNOWNED');

      const stopOwned = await stopOwnedService(loaded, 'owned-echo');
      expect(stopOwned.action).toBe('STOPPED_GRACEFULLY');
    } finally {
      await stopOwnedService(loaded, 'owned-echo');
      await new Promise<void>((r) => extServer.close(() => r()));
    }
  });

  it('redige segredos e tokens em linhas de log', () => {
    const raw = 'Authorization: Bearer secret-demo-1234567890 api_key=abc123xyz';
    const redacted = redactLogLine(raw);
    expect(redacted).not.toContain('secret-demo-1234567890');
    expect(redacted).not.toContain('abc123xyz');
    expect(redacted).toContain('[REDACTED]');
  });
});
