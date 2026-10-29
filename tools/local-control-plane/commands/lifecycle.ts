import { spawnSync } from 'node:child_process';
import type { LoadedManifest } from '../config/loader.js';
import {
  resolveDependencyOrder,
  startService,
  stopOwnedService,
  type StartOutcome,
  type StopOutcome
} from '../runtime/supervisor.js';

export async function runStartCommand(
  loaded: LoadedManifest,
  serviceId: string | undefined,
  json: boolean
): Promise<number> {
  const ordered = resolveDependencyOrder(
    loaded.manifest.services,
    serviceId ? [serviceId] : undefined
  );
  const outcomes: StartOutcome[] = [];
  for (const svc of ordered) {
    const res = await startService(loaded, svc.id);
    outcomes.push(res);
  }
  const hasFailure = outcomes.some((o) => o.action === 'FAILED');
  if (json) {
    console.log(JSON.stringify({ ok: !hasFailure, outcomes }, null, 2));
  } else {
    for (const o of outcomes) {
      console.log(`  [start:${o.action}] ${o.serviceId} — ${o.detail}`);
    }
  }
  return hasFailure ? 1 : 0;
}

export async function runStopCommand(
  loaded: LoadedManifest,
  serviceId: string | undefined,
  json: boolean
): Promise<number> {
  const ordered = resolveDependencyOrder(
    loaded.manifest.services,
    serviceId ? [serviceId] : undefined
  ).reverse();
  const outcomes: StopOutcome[] = [];
  for (const svc of ordered) {
    if (!serviceId) {
      // Sem alvo específico, apenas encerra PIDs sob posse do Control Plane
      const res = await stopOwnedService(loaded, svc.id);
      if (res.action !== 'NOT_RUNNING') outcomes.push(res);
    } else {
      outcomes.push(await stopOwnedService(loaded, svc.id));
    }
  }
  if (json) {
    console.log(JSON.stringify({ ok: true, outcomes }, null, 2));
  } else if (outcomes.length === 0) {
    console.log('Nenhum processo próprio em execução para encerrar.');
  } else {
    for (const o of outcomes) {
      console.log(`  [stop:${o.action}] ${o.serviceId} — ${o.detail}`);
    }
  }
  return outcomes.some((o) => o.action === 'REFUSED_EXTERNAL_UNOWNED') ? 2 : 0;
}

export async function runRestartCommand(
  loaded: LoadedManifest,
  serviceId: string | undefined,
  json: boolean
): Promise<number> {
  const stopCode = await runStopCommand(loaded, serviceId, false);
  if (stopCode !== 0 && !json) {
    console.log('Aviso: serviço externo sem posse não foi interrompido; restart não duplicará processo.');
  }
  return runStartCommand(loaded, serviceId, json);
}

export function runQuickSuiteCommand(
  loaded: LoadedManifest,
  suite: string,
  json: boolean
): number {
  const map: Record<string, string[]> = {
    smoke: ['tests/system'],
    contracts: ['tests/contracts'],
    recovery: ['tests/recovery'],
    security: ['tests/security'],
    all: ['tests/unit', 'tests/integration', 'tests/security', 'tools']
  };
  const targets = map[suite] ?? map.all!;
  const res = spawnSync('pnpm', ['exec', 'vitest', 'run', ...targets], {
    cwd: loaded.paths.paymentsDir,
    encoding: 'utf8',
    env: process.env
  });
  if (json) {
    console.log(JSON.stringify({ suite, ok: res.status === 0, exitCode: res.status }, null, 2));
  } else {
    process.stdout.write(res.stdout ?? '');
    process.stderr.write(res.stderr ?? '');
  }
  return res.status ?? 1;
}
