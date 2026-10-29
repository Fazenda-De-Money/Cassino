import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { redactString } from '../../../src/security/logger.js';
import type { LoadedManifest } from '../config/loader.js';
import { collectSystemHealth } from '../monitoring/probes.js';
import { readRecentStateHistory } from '../monitoring/state-history.js';
import { listListeningTcpPorts } from '../runtime/ports.js';
import { runDoctorDiagnostics } from '../validation/doctor.js';

export function redactLogLine(line: string): string {
  const base = redactString(line);
  return base
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]')
    .replace(
      /((?:api[_-]?key|secret|token|password|pepper|authorization)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,}]+)/gi,
      '$1[REDACTED]'
    );
}

function readGitBranchSafe(dir: string): string | null {
  if (!existsSync(dir)) return null;
  try {
    return execFileSync('git', ['-C', dir, 'branch', '--show-current'], {
      encoding: 'utf8',
      timeout: 2000
    }).trim();
  } catch {
    return null;
  }
}

export async function runStatusCommand(loaded: LoadedManifest, json: boolean): Promise<number> {
  const health = await collectSystemHealth(loaded);
  if (json) {
    console.log(JSON.stringify(health, null, 2));
    return health.overallStatus === 'OFFLINE' ? 1 : 0;
  }
  console.log(`CORE_ZERO Local Control Plane — status geral: ${health.overallStatus} (${health.checkedAt})`);
  for (const s of health.services) {
    const pidText = s.process.pids.length > 0 ? `pids=${s.process.pids.join(',')}` : 'pid=—';
    const latText = s.readiness.latencyMs !== null ? `${s.readiness.latencyMs}ms` : '—';
    console.log(
      `  [${s.status.padEnd(14)}] ${s.id.padEnd(18)} ${s.host}:${String(s.port).padEnd(5)} ${pidText.padEnd(14)} lat=${latText}`
    );
  }
  return health.overallStatus === 'OFFLINE' ? 1 : 0;
}

export async function runInventoryCommand(loaded: LoadedManifest, json: boolean): Promise<number> {
  const health = await collectSystemHealth(loaded);
  const listeners = listListeningTcpPorts();
  const worktrees = [
    { terminal: 'T1', dir: loaded.paths.financialCoreDir },
    { terminal: 'T2', dir: loaded.paths.gameEngineDir },
    { terminal: 'T3', dir: loaded.paths.backofficeDir },
    { terminal: 'T4', dir: loaded.paths.paymentsDir }
  ].map((w) => ({
    ...w,
    exists: existsSync(w.dir),
    branch: readGitBranchSafe(w.dir)
  }));

  const payload = {
    checkedAt: new Date().toISOString(),
    worktrees,
    services: health.services.map((s) => ({
      id: s.id,
      terminal: s.terminal,
      port: s.port,
      status: s.status,
      configured: s.configured,
      configReasons: s.configReasons
    })),
    activeManagedListeners: listeners.filter((l) =>
      loaded.manifest.services.some((s) => s.port === l.port)
    )
  };
  if (json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log('Inventário Local (somente leitura):');
    for (const w of worktrees) {
      console.log(`  ${w.terminal}: ${w.dir} (branch=${w.branch ?? 'N/A'}, exists=${w.exists})`);
    }
    for (const s of payload.services) {
      console.log(`  - ${s.id} (${s.terminal}, :${s.port}) => ${s.status}`);
    }
  }
  return 0;
}

export async function runHealthCommand(loaded: LoadedManifest, json: boolean): Promise<number> {
  const health = await collectSystemHealth(loaded);
  if (json) {
    console.log(JSON.stringify(health, null, 2));
  } else {
    for (const s of health.services) {
      const q = s.queueMetrics
        ? ` queue(pending=${s.queueMetrics.pending ?? 0},dlq=${s.queueMetrics.openDlq ?? 0})`
        : '';
      console.log(
        `${s.id.padEnd(18)} ${s.status.padEnd(14)} live=${s.liveness.detail} | ready=${s.readiness.detail}${q}`
      );
    }
  }
  return health.overallStatus === 'OFFLINE' ? 1 : 0;
}

export async function runDoctorCommand(loaded: LoadedManifest, json: boolean): Promise<number> {
  const report = await runDoctorDiagnostics(loaded);
  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Doctor CORE_ZERO — ok=${report.ok}`);
    for (const c of report.checks) {
      console.log(`  [${c.status}] ${c.id}: ${c.detail}`);
    }
  }
  return report.ok ? 0 : 1;
}

export function runLogsCommand(
  loaded: LoadedManifest,
  serviceId: string | undefined,
  linesCount: number,
  json: boolean
): number {
  const targets = serviceId
    ? loaded.manifest.services.filter((s) => s.id === serviceId)
    : loaded.manifest.services.filter((s) => s.logFile !== null);

  const output = targets.map((svc) => {
    const filePath = svc.logFile ?? resolve(loaded.paths.logsDir, `${svc.id}.log`);
    if (!existsSync(filePath)) {
      return { serviceId: svc.id, logFile: filePath, exists: false, lines: [] as string[] };
    }
    const rawLines = readFileSync(filePath, 'utf8').trimEnd().split('\n');
    const tail = rawLines.slice(-Math.max(1, linesCount)).map((l) => redactLogLine(l));
    return { serviceId: svc.id, logFile: filePath, exists: true, lines: tail };
  });

  if (json) {
    console.log(JSON.stringify({ logs: output }, null, 2));
  } else {
    for (const entry of output) {
      console.log(`=== LOGS ${entry.serviceId} (${entry.logFile}) ===`);
      if (!entry.exists) {
        console.log('  (arquivo de log ausente)');
      } else {
        for (const l of entry.lines) console.log(l);
      }
    }
  }
  return 0;
}

export async function runReportCommand(loaded: LoadedManifest, json: boolean): Promise<number> {
  const [health, doctor] = await Promise.all([
    collectSystemHealth(loaded),
    runDoctorDiagnostics(loaded)
  ]);
  mkdirSync(loaded.paths.stateDir, { recursive: true, mode: 0o700 });
  const outPath = resolve(loaded.paths.stateDir, 'control-plane-report.json');
  const payload = {
    generatedAt: new Date().toISOString(),
    localOnly: true,
    realMoneyEnabled: false,
    envProfile: loaded.paths.envProfile,
    health,
    doctor,
    recentStateHistory: readRecentStateHistory(loaded.paths.stateHistoryFile, 15)
  };
  writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  if (json) {
    console.log(JSON.stringify({ reportPath: outPath, ...payload }, null, 2));
  } else {
    console.log(`Relatório salvo em ${outPath} (status=${health.overallStatus}, doctorOk=${doctor.ok})`);
  }
  return doctor.ok ? 0 : 1;
}
